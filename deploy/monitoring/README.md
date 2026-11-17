# Noxtill production monitoring

Grafana Cloud is the dashboard and storage. Alloy runs separately from the application
Compose project on the same EC2 host. No monitoring port is published publicly.

## Data collected

- Every backend HTTP request: module, method, response class, duration. Labels use a fixed
  allowlist; URLs, user IDs, email addresses, and tenant IDs are never metric labels.
- Selected HTTP flows: signup, login, email verification, password reset, Google Business
  Profile connect, public forms, and demo requests. These measure HTTP outcomes.
- Actual OTP, sign-in email, and password reset email delivery acceptance by the provider.
- Node.js runtime metrics. EC2 host metrics will appear after the separate read-only
  Grafana CloudWatch integration is connected in the Grafana Cloud portal.

The collector has no Docker socket, host filesystem mount, privileged mode, or raw log export.
Container-level CPU/memory and production logs are not connected yet. The dashboard does not
yet measure correctness of every background job or browser interaction.
Those require explicit events or synthetic journey tests. CloudWatch EC2 recovery and AWS Budget
alerts remain independent of Grafana.

## Grafana Cloud credentials

Create a **stack-scoped** Cloud access policy with `metrics:write` (a token with
`logs:write` also works, but log export is currently disabled).
Generate one token and save it outside Git. In the Cloud Portal, copy the Prometheus Remote
Write URL and username. The Grafana stack URL alone is
not an ingest endpoint.

Create `/opt/noxtill/monitoring/.env` (mode 600) with:

```dotenv
GRAFANA_PROMETHEUS_URL=https://.../api/prom/push
GRAFANA_PROMETHEUS_USER=...
GRAFANA_CLOUD_API_KEY=...
```

Place `compose.yml` and `config.alloy` from this directory in the same directory on the
server. Validate with `docker run --rm -v /opt/noxtill/monitoring/config.alloy:/etc/alloy/config.alloy:ro grafana/alloy:v1.21.3 validate /etc/alloy/config.alloy`, then run
`docker compose -p noxtill-monitoring -f /opt/noxtill/monitoring/compose.yml up -d`.
The application is in the external `aws_default` Docker network.

Import `noxtill-overview.json` in Grafana Dashboards, selecting the stack's Prometheus
data source when prompted. Set alerts for backend scrape `up == 0`, sustained 5xx
rate, high latency, host disk and memory, and OTP delivery failures. Add independent public
synthetic checks for `https://noxtill.com/` and `/api/v1/health/ready` so an EC2 outage
does not also silence its own detection.

Keep the scrape interval at 60 seconds and review active series and log usage in Grafana
Cloud Free before increasing collection. Rotate the ingest token if it is exposed. Do not
commit `.env`, API keys, raw logs, or customer data to this repository.
