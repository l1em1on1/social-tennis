# Email (ADR-0019): Azure Communication Services sends the sign-in emails from
# the club's own domain, and the DNS records that prove the domain is ours are
# created in its Cloudflare zone.
#
# It takes two applies, because Azure checks the DNS records between them:
#
#   1. domain_verified = false  creates the mail resources and the DNS records.
#   2. scripts/setup-domain.sh  asks Azure to check the records and waits.
#   3. domain_verified = true   links the domain to the sending resource. Only
#                               then is there anything for the API to send with.
#
# The provider has no resource for step 2, and Azure refuses to link a domain
# it hasn't verified, so one apply can't do all three.

terraform {
  required_providers {
    cloudflare = {
      source = "cloudflare/cloudflare"
    }
  }
}

variable "name" {
  description = "Prefix for resource names."
  type        = string
}

variable "service_name" {
  description = "Name of the Email Communication Service, unique across Azure."
  type        = string
}

variable "resource_group_name" {
  description = "Resource group to create everything in."
  type        = string
}

variable "resource_group_id" {
  description = "Id of that resource group. Seeds the suffix that makes the globally unique names unique."
  type        = string
}

variable "domain" {
  description = "Domain the email is sent from. Its DNS zone must be in the Cloudflare account the API token belongs to."
  type        = string
}

variable "domain_verified" {
  description = "Azure has verified the DNS records (scripts/setup-domain.sh). Links the domain so email can be sent."
  type        = bool
}

locals {
  # The sender Azure creates on every custom domain. Spelled as Azure does, and
  # as infra/main.tf adopts it: another case would replace it.
  sender = "DoNotReply"

  # Communication Services names are unique across Azure, not per subscription.
  suffix = substr(sha1(var.resource_group_id), 0, 6)

  # Azure reports each record's name relative to the domain; Cloudflare wants
  # the full name.
  records = azurerm_email_communication_service_domain.this.verification_records[0]
  dkim = {
    for key, record in { dkim = local.records.dkim[0], dkim2 = local.records.dkim2[0] } :
    key => {
      name  = endswith(record.name, var.domain) ? record.name : "${record.name}.${var.domain}"
      value = record.value
    }
  }
}

resource "azurerm_email_communication_service" "this" {
  name                = var.service_name
  resource_group_name = var.resource_group_name
  data_location       = "UK"
}

resource "azurerm_email_communication_service_domain" "this" {
  name              = var.domain
  email_service_id  = azurerm_email_communication_service.this.id
  domain_management = "CustomerManaged"
}

# The resource the API holds a connection string for.
resource "azurerm_communication_service" "this" {
  name                = "${var.name}-communication-${local.suffix}"
  resource_group_name = var.resource_group_name
  data_location       = "UK"
}

resource "azurerm_communication_service_email_domain_association" "this" {
  count = var.domain_verified ? 1 : 0

  communication_service_id = azurerm_communication_service.this.id
  email_service_domain_id  = azurerm_email_communication_service_domain.this.id
}

# Who an email says it's from: its name in an inbox, beside the address. Azure
# makes this sender, named after its address, with every custom domain, so
# infra/main.tf adopts it. Only once the domain is verified: on the apply that
# creates the domain there's none to adopt yet.
resource "azurerm_email_communication_service_domain_sender_username" "this" {
  count = var.domain_verified ? 1 : 0

  name                    = local.sender
  email_service_domain_id = azurerm_email_communication_service_domain.this.id
  display_name            = "Hits & Giggles"
}

data "cloudflare_zone" "this" {
  filter = {
    name = var.domain
  }
}

# Proves to Azure that the domain is ours.
resource "cloudflare_dns_record" "domain_verification" {
  zone_id = data.cloudflare_zone.this.id
  name    = var.domain
  type    = "TXT"
  content = "\"${local.records.domain[0].value}\""
  ttl     = 3600
  comment = "Azure Communication Services: domain ownership"
}

# SPF: Azure's servers may send as this domain, and so may Cloudflare's, which
# forward the privacy address's mail (Email Routing, turned on by hand:
# ADR-0019). A domain may have only one SPF record: a further sender goes in
# here too. Azure's value ends in -all, and has to: its check fails on ~all,
# which Cloudflare's own examples use.
# https://learn.microsoft.com/en-us/azure/communication-services/concepts/email/email-domain-configuration-troubleshooting
resource "cloudflare_dns_record" "spf" {
  zone_id = data.cloudflare_zone.this.id
  name    = var.domain
  type    = "TXT"
  content = "\"${replace(local.records.spf[0].value, " -all", " include:_spf.mx.cloudflare.net -all")}\""
  ttl     = 3600
  comment = "SPF: Azure Communication Services, Cloudflare Email Routing"

  # Without it, a value that ends another way would leave Cloudflare out and
  # say nothing.
  lifecycle {
    precondition {
      condition     = endswith(local.records.spf[0].value, " -all")
      error_message = "Azure's SPF value no longer ends in \" -all\", so Cloudflare's include can't be added to it. Change the spf record in infra/modules/email/main.tf (ADR-0019)."
    }
  }
}

# DKIM: Azure signs each email, and these point at the keys that check it.
# Not proxied: a proxied CNAME answers with Cloudflare's addresses.
resource "cloudflare_dns_record" "dkim" {
  for_each = local.dkim

  zone_id = data.cloudflare_zone.this.id
  name    = each.value.name
  type    = "CNAME"
  content = each.value.value
  ttl     = 3600
  proxied = false
  comment = "Azure Communication Services: DKIM"
}

# DMARC: tells receivers a policy exists, which Gmail and Outlook expect of a
# sender. p=none only reports; tighten it to quarantine once the reports show
# that all our mail passes. They're daily totals for each sending server, with no
# addressees. Cloudflare Email Routing forwards them, by a rule added by hand.
resource "cloudflare_dns_record" "dmarc" {
  zone_id = data.cloudflare_zone.this.id
  name    = "_dmarc.${var.domain}"
  type    = "TXT"
  content = "\"v=DMARC1; p=none; rua=mailto:dmarc@${var.domain}\""
  ttl     = 3600
  comment = "DMARC policy for mail from this domain"
}

output "sending_enabled" {
  description = "The domain is linked, so the connection string can send."
  value       = var.domain_verified
}

output "connection_string" {
  description = "Connection string of the Communication Services resource."
  value       = azurerm_communication_service.this.primary_connection_string
  sensitive   = true

  # Handing it out before the link exists would start an API that can't send.
  depends_on = [azurerm_communication_service_email_domain_association.this]
}

output "from_address" {
  description = "Sender address."
  value       = "${local.sender}@${var.domain}"
}

output "email_service_name" {
  description = "Name of the Email Communication Service, for az commands."
  value       = azurerm_email_communication_service.this.name
}
