# The database: one Neon project on the free plan.
#
# This module's whole contract is its outputs. If the Neon provider ever
# becomes a problem, create the project by hand in the Neon console and replace
# this module with one that returns the same outputs from variables.

terraform {
  required_providers {
    neon = {
      source = "kislerdm/neon"
    }
  }
}

variable "name" {
  description = "Project name."
  type        = string
}

variable "neon_org_id" {
  description = "Neon organisation id."
  type        = string
}

variable "neon_region" {
  description = "Neon region id."
  type        = string
}

resource "neon_project" "this" {
  name      = var.name
  org_id    = var.neon_org_id
  region_id = var.neon_region

  # The free plan keeps at most six hours of point-in-time history.
  history_retention_seconds = 21600

  branch {
    name          = "production"
    database_name = "tennis"
    role_name     = "tennis"
  }

  # The smallest compute, never autoscaled, so usage stays inside the free
  # plan's monthly compute-hours. It suspends by itself when idle.
  primary_compute {
    autoscaling_limit_min_cu = 0.25
    autoscaling_limit_max_cu = 0.25
  }
}

output "connection_string" {
  description = "Npgsql connection string for the API."
  sensitive   = true

  # database_host is the direct endpoint, not the pooler: startup migration
  # holds a session advisory lock, which a pooled connection would break.
  # VerifyFull checks the server certificate and its host name.
  # Neon suspends after five idle minutes, ending every open connection, and the
  # API can stay up for longer. Npgsql's default keeps an idle connection just as
  # long, so the next request could be handed a dead one and fail (Neon docs,
  # "Connection errors"). At a minute they are closed well before.
  value = join(";", [
    "Host=${neon_project.this.database_host}",
    "Database=${neon_project.this.database_name}",
    "Username=${neon_project.this.database_user}",
    "Password=${neon_project.this.database_password}",
    "SSL Mode=VerifyFull",
    "Connection Idle Lifetime=60",
  ])
}

output "database_name" {
  description = "Name of the app's database. Also where the migration lock is taken, since a Neon role may not be allowed into the postgres database."
  value       = neon_project.this.database_name
}

output "libpq_uri" {
  description = "The same database as a libpq connection URI, for pg_dump in the backup job (#137)."
  sensitive   = true

  # Direct endpoint, like the API. verify-full against the system's CA bundle
  # (sslrootcert=system, libpq 16 and later) checks Neon's certificate and
  # host name.
  value = format(
    "postgresql://%s:%s@%s/%s?sslmode=verify-full&sslrootcert=system",
    urlencode(neon_project.this.database_user),
    urlencode(neon_project.this.database_password),
    neon_project.this.database_host,
    neon_project.this.database_name,
  )
}
