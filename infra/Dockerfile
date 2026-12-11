# The infrastructure toolbox: Terraform plus the Azure CLI, so neither is ever
# installed on the host (ADR-0005). Terraform's azurerm provider signs in
# through the `az` login held in this image's volume, which is why the two
# live in one image.
#
# Pinned by tag and digest; Dependabot's docker ecosystem moves both.
FROM hashicorp/terraform:1.17.3@sha256:6d6999dfef9c3b8c2e2b34bd13cd8c5f856b17565933d505c62add4893891a0f AS terraform

FROM mcr.microsoft.com/azure-cli:2.94.1@sha256:32a819682322c5479caff119b47bf5d74ee2c745f779220b719046560c37903a
# `az communication email …`, which scripts/setup-domain.sh uses to have Azure
# verify the sending domain (ADR-0020). Not part of the core CLI. Pinned (#113),
# but Dependabot can't watch a CLI extension: bump it by hand, from the VERSION
# in Azure/azure-cli-extensions src/communication/setup.py.
RUN az extension add --name communication --version 1.14.0
COPY --from=terraform /bin/terraform /usr/local/bin/terraform
WORKDIR /infra
