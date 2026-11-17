import { createServer } from 'node:http';
import type { Request, Response, NextFunction } from 'express';
import {
  Counter,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from '@prometheus-io/client';

const registry = new Registry();
registry.setDefaultLabels({ service: 'noxtill-backend' });

const requests = new Counter({
  name: 'noxtill_http_requests_total',
  help: 'HTTP requests by module, method, and response class.',
  labelNames: ['module', 'method', 'status_class'] as const,
  registers: [registry],
});
const duration = new Histogram({
  name: 'noxtill_http_request_duration_seconds',
  help: 'HTTP response duration by module and method.',
  labelNames: ['module', 'method'] as const,
  buckets: [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});
const flows = new Counter({
  name: 'noxtill_flow_events_total',
  help: 'Outcome of selected user-facing application flows.',
  labelNames: ['flow', 'outcome'] as const,
  registers: [registry],
});

// Only a fixed list can become a metric label. Never use URLs, IDs, emails, or tenant names.
const MODULES = new Set([
  'auth',
  'onboarding',
  'users',
  'businesses',
  'customers',
  'products',
  'orders',
  'sales',
  'payments',
  'billing',
  'inventory',
  'bookings',
  'staff',
  'branches',
  'reports',
  'settings',
  'integrations',
  'listings',
  'reviews',
  'messaging',
  'marketing',
  'public',
  'book-a-demo',
  'webhooks',
  'finance',
  'expenses',
  'projects',
  'helpdesk',
  'voice',
  'ads',
  'website',
  'assistant',
  'social',
  'deliveries',
  'exports',
  'health',
]);

function labelsFor(path: string): { module: string; flow?: string } {
  const clean = path.split('?')[0].replace(/^\/api\/v1\/?/, '');
  const parts = clean.split('/').filter(Boolean);
  const module = MODULES.has(parts[0]) ? parts[0] : 'other';
  const flow =
    clean === 'auth/signup'
      ? 'signup'
      : clean === 'auth/login'
        ? 'login'
        : clean === 'auth/verification/resend'
          ? 'verification_resend'
          : clean === 'auth/verify-email'
            ? 'email_verification'
            : clean === 'auth/password/forgot'
              ? 'password_reset_request'
              : clean === 'auth/password/reset'
                ? 'password_reset'
                : clean === 'integrations/gmb/connect'
                  ? 'google_business_connect'
                  : clean === 'integrations/gmb/callback'
                    ? 'google_business_callback'
                    : clean === 'public/legal/forms'
                      ? 'public_form'
                      : clean === 'book-a-demo'
                        ? 'demo_request'
                        : undefined;
  return { module, flow };
}

export function httpMetrics(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (process.env.METRICS_ENABLED !== 'true') return next();
  const start = process.hrtime.bigint();
  const { module, flow } = labelsFor(req.path);
  res.once('finish', () => {
    const method = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(
      req.method,
    )
      ? req.method
      : 'OTHER';
    const statusClass = `${Math.floor(res.statusCode / 100)}xx`;
    requests.inc({ module, method, status_class: statusClass });
    duration.observe(
      { module, method },
      Number(process.hrtime.bigint() - start) / 1e9,
    );
    if (flow) {
      flows.inc({
        flow,
        outcome: res.statusCode < 400 ? 'http_success' : 'http_failure',
      });
    }
  });
  next();
}

export function recordFlowEvent(
  flow: string,
  outcome: 'success' | 'failure',
): void {
  if (process.env.METRICS_ENABLED === 'true') flows.inc({ flow, outcome });
}

/** Separate internal-only port. Docker Compose never publishes it to the internet. */
export function startMetricsServer(): void {
  if (process.env.METRICS_ENABLED !== 'true') return;
  collectDefaultMetrics({ register: registry, prefix: 'noxtill_' });
  const server = createServer((req, res) => {
    if (req.url !== '/metrics') {
      res.writeHead(404).end();
      return;
    }
    void registry
      .metrics()
      .then((body) => {
        res.writeHead(200, { 'Content-Type': registry.contentType }).end(body);
      })
      .catch(() => res.writeHead(500).end());
  });
  server.listen(9464, '0.0.0.0');
}
