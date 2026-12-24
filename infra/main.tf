# PoC hosting (ADR-0019): Azure Container Apps + Neon Postgres, scaled to zero.
#
#   Browser ──https──> web (public ingress)
#                        │ https, to api's internal address in the environment
#                        v
#                      api (internal ingress only)
#                        │ TLS, direct connection
#                        v
#                      Neon Postgres
#
# The app can also be served at the club's own domain, with DNS in Cloudflare
# and a certificate managed by Azure.
#
# The api also sends the sign-in emails, through Azure Communication Services,
# once email_domain is set and verified.

locals {
  name = "social-tennis"
}

resource "azurerm_resource_group" "this" {
  name     = local.name
  location = var.region
}

# Apply's identity can change this resource group and nothing outside it
# (#111), so it can't create it: scripts/setup-hosting.sh does, and Terraform
# adopts it here. Where the group is already in the state, as on a setup from
# before #111, this does nothing.
data "azurerm_client_config" "current" {}

import {
  to = azurerm_resource_group.this
  id = "/subscriptions/${data.azurerm_client_config.current.subscription_id}/resourceGroups/${local.name}"
}

module "database" {
  source = "./modules/database"

  name        = local.name
  neon_org_id = var.neon_org_id
  neon_region = var.neon_region
}

locals {
  # Unique across Azure, not per subscription. Named here, not in the module,
  # as adopting the sender below needs it: an import that reads the module it
  # imports into is a cycle.
  email_service_name = "${local.name}-email-${substr(sha1(azurerm_resource_group.this.id), 0, 6)}"
}

# Absent until a domain is named, so the app can be deployed without one.
module "email" {
  source = "./modules/email"
  count  = var.email_domain == "" ? 0 : 1

  name                = local.name
  resource_group_name = azurerm_resource_group.this.name
  resource_group_id   = azurerm_resource_group.this.id
  service_name        = local.email_service_name
  domain              = var.email_domain
  domain_verified     = var.email_domain_verified
}

# Azure made the sender with the domain, so Terraform adopts it to name it
# (modules/email). Where it's already in the state, this does nothing.
import {
  for_each = var.email_domain != "" && var.email_domain_verified ? { email = 0 } : {}
  to       = module.email[each.value].azurerm_email_communication_service_domain_sender_username.this[0]
  id       = "${azurerm_resource_group.this.id}/providers/Microsoft.Communication/emailServices/${local.email_service_name}/domains/${var.email_domain}/senderUsernames/DoNotReply"
}

locals {
  email_sending = one(module.email[*].sending_enabled) == true
}

module "compute" {
  source = "./modules/compute"

  name                = local.name
  location            = azurerm_resource_group.this.location
  resource_group_name = azurerm_resource_group.this.name

  web_image     = var.web_image_digest != null ? "${var.image_repository_prefix}-web@${var.web_image_digest}" : "${var.image_repository_prefix}-web:${var.image_tag}"
  api_image     = var.api_image_digest != null ? "${var.image_repository_prefix}-api@${var.api_image_digest}" : "${var.image_repository_prefix}-api:${var.image_tag}"
  web_always_on = var.web_always_on
  api_always_on = var.api_always_on
  long_cooldown = var.long_cooldown
  admin_emails  = var.admin_emails

  push_signing_key      = var.push_signing_key
  privacy_contact_email = var.privacy_contact_email

  database_connection_string = module.database.connection_string
  database_name              = module.database.database_name

  public_url = var.app_domain != "" && var.app_domain_ready ? "https://${var.app_domain}" : null

  email_enabled           = local.email_sending
  email_connection_string = local.email_sending ? module.email[0].connection_string : null
  email_from_address      = local.email_sending ? module.email[0].from_address : null
}

# A nightly dump of the database, and one before each deploy (#137).
module "backup" {
  source = "./modules/backup"

  name                         = local.name
  location                     = azurerm_resource_group.this.location
  resource_group_name          = azurerm_resource_group.this.name
  resource_group_id            = azurerm_resource_group.this.id
  container_app_environment_id = module.compute.environment_id
  database_uri                 = module.database.libpq_uri
}

# Absent until a hostname is named. The app keeps answering on Azure's address
# as well; app_domain_ready only decides which one it calls its own.
module "domain" {
  source = "./modules/domain"
  count  = var.app_domain == "" ? 0 : 1

  domain = var.app_domain
  zone   = coalesce(var.app_domain_zone, var.email_domain, var.app_domain)

  web_app_id                        = module.compute.web_app_id
  web_custom_domain_verification_id = module.compute.web_custom_domain_verification_id
  environment_id                    = module.compute.environment_id
  environment_static_ip             = module.compute.environment_static_ip
}

# Emails the owner once a month's cost reaches the budget, or is forecast to. It stops nothing, and a month that costs
# less says nothing, even past the free grant.
resource "azurerm_consumption_budget_resource_group" "this" {
  name              = "${local.name}-budget"
  resource_group_id = azurerm_resource_group.this.id

  amount     = var.monthly_budget
  time_grain = "Monthly"

  time_period {
    start_date = var.budget_start_date
  }

  notification {
    operator       = "GreaterThanOrEqualTo"
    threshold      = 100
    threshold_type = "Actual"
    contact_emails = [var.alert_email]
  }

  notification {
    operator       = "GreaterThanOrEqualTo"
    threshold      = 100
    threshold_type = "Forecasted"
    contact_emails = [var.alert_email]
  }
}
