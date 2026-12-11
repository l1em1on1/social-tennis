# The infrastructure toolbox: Terraform plus the Azure CLI, so neither is ever
# installed on the host (ADR-0005). Terraform's azurerm provider signs in
# through the `az` login held in this image's volume, which is why the two
# live in one image.
#
# Pinned by tag and digest; Dependabot's docker ecosystem moves both.
FROM hashicorp/terraform:1.17.2@sha256:6e9c1e647c31a960dc9b59e13272f9111d90010c10b717f77ffb324767660475 AS terraform

FROM mcr.microsoft.com/azure-cli:2.94.0@sha256:0bcd21fe0c494530e7fb9fdef3f9f848b1802d7f58b9111345256b2c5f7ff9e0
# `az communication email …`, which scripts/setup-domain.sh uses to have Azure
# verify the sending domain (ADR-0020). Not part of the core CLI. Pinned (#113),
# but Dependabot can't watch a CLI extension: bump it by hand, from the VERSION
# in Azure/azure-cli-extensions src/communication/setup.py.
RUN az extension add --name communication --version 1.14.0
COPY --from=terraform /bin/terraform /usr/local/bin/terraform
WORKDIR /infra
