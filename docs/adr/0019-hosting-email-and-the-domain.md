---
status: accepted
---

# Hosting, email and the domain

The app is a proof of concept, and should cost as close to nothing as it can until the club depends on it. What runs where is in `docs/architecture.md`, "Deployment".

## Decision

**Hosting**

- **Azure Container Apps for `web` and `api`, and Neon for Postgres,** both scaled to zero when idle. Images are in GitHub's registry. Terraform in `infra/` creates all of it.
- **The topology is compose's:** `web` is public, and `api` has internal ingress only, over https.
- **Scheduled work is a Container Apps Job** that starts the API image, runs one job and exits. Nothing runs all the time.
- **No probe touches the database,** or Neon would never suspend.
- **Each app runs one replica.** The API migrates as it starts, and its sign-in limits per client and across clients, and its notification queue, are in memory.
- **A dump is taken nightly and before each deploy,** and kept outside Neon, whose free plan keeps only hours of history.

**Email**

- **Azure Communication Services sends,** from the club's own domain. It is in the subscription the app already has: no second vendor or key.
- **The API sends through one interface,** `IEmailSender`, and configuration picks the provider. The default writes to the log, so development needs no mail account. Outside Development the API refuses to start on it unless that is asked for.
- **Cloudflare forwards mail sent to the privacy address** to the owner's inbox. Azure only sends.

**The domain**

- **The app answers at the club's own domain,** with a certificate Azure issues and renews. Sign-in links carry the domain the email comes from.
- **DNS is at Cloudflare, not proxied,** and Terraform owns the records. `www` is the exception: it is proxied, only for a Cloudflare rule to redirect it to the app.

## Turned down

- **AWS EC2 and RDS.** About $40 a month, which a proof of concept doesn't justify.
- **One small VPS running the compose file.** No cold starts, but not free. It is the next step if cold starts become the complaint.
- **One replica always running.** It leaves the free grant. Terraform keeps it as a switch for each app.
- **Another email provider** (Resend, Postmark). A second account and key, set up outside Terraform.
- **Cloudflare's proxy in front.** Azure still needs the domain and a certificate, so it adds a layer and removes none.

## Consequences

- **Cold starts.** The first visit after an idle spell waits for `web`, then `api`, then the database.
- **Before the API scales out,** migrations become a scripted step, and the limits and the queue need a shared store.
- **Email and the domain each take two deploys,** with `scripts/setup-domain.sh` between them: Azure verifies a domain, and issues a certificate, only once the first deploy's records exist.
- **A send is "accepted", not "delivered".** A later bounce isn't reported.
- Nothing ties the app to this host: the images are ordinary containers, and the database is plain Postgres.
