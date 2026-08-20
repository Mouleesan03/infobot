# Infonits AI Agent

A production-oriented web-agency operations dashboard built with Next.js, TypeScript, Vercel AI SDK, OpenAI models through Vercel AI Gateway, and Supabase.

## First-version capabilities

- Manage client websites and client records.
- Accept natural-language operations tasks in a streaming agent chat.
- Run registered-site uptime, HTTPS/TLS validity, response-time, HTTP-header, and WordPress REST checks.
- Track domain registrar, domain expiry, hosting provider, non-secret account username, and hosting expiry.
- Raise prioritized renewal alerts at 60, 30, and 14 days before expiry.
- Restrict the complete workspace and every operational API to one configured CEO email.
- Load clients, websites, open issues, checks, and activity history from Supabase when connected.
- Run a protected scheduled-monitoring endpoint for Supabase Scheduler or another trusted scheduler.
- Use ICANN/IANA RDAP discovery during live checks to refresh supported domain registration expiry data.
- Accept signed, read-only WordPress health reports from the optional Infonits companion plugin.
- Create prioritized maintenance reports with critical, high, medium, and low severity.
- Maintain an activity and approval audit trail.
- Require administrator approval for email, publishing, WordPress changes, quotations, invoices, or deletion.
- Run without credentials in deterministic demo mode for local evaluation.

## Architecture

- `app/` — dashboard and API route handlers.
- `lib/agent.ts` — reusable `ToolLoopAgent` and safety policy.
- `lib/tools/` — individually typed tools; add future capabilities here.
- `lib/monitor.ts` — read-only monitoring engine and report prioritization.
- `supabase/migrations/` — relational schema, indexes, audit tables, and row-level security.
- `supabase/seed.sql` — sample Infonits client portfolio.

Future WordPress plugin/theme checks, email alerts, quotations, invoices, content posting, and scheduled monitoring should each be a separate tool. Any tool that mutates data, communicates externally, or creates a financial commitment must be included in the agent's `toolApproval` policy.

## Local setup

1. Use Node.js 22.13 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add the services you want to connect.
4. Run `npm run dev` and open the printed local URL.

No credentials are required to evaluate the dashboard, site management, demo checks, reports, and deterministic agent responses.

Local development uses the CEO bypass unless `DEV_ADMIN_BYPASS=false`. Production never uses this bypass. Set `ADMIN_EMAIL` to the exact email of the sole CEO administrator before publishing.

## Supabase setup

1. Create a Supabase project.
2. Run the files in `supabase/migrations/` in filename order in the SQL editor.
3. Optionally run `supabase/seed.sql`.
4. Add the project URL, anon key, and service-role key to `.env.local`.

The schema supports organizations, role-aware profiles, clients, websites, check history, issues, conversations, approvals, and activity events. Row-level security isolates agency organizations. Keep the service-role key server-only.

Hosting usernames are treated as non-secret account identifiers. Never store passwords, recovery codes, API keys, or private keys in the website record; keep those in an approved password manager.

## Scheduled monitoring

Call `GET /api/monitor/scheduled` with `Authorization: Bearer <MONITORING_CRON_SECRET>` from a trusted daily scheduler. The endpoint checks every registered website sequentially, stores results and issues, refreshes renewal alerts, and records the portfolio report. Configure it in Supabase Cron/Scheduler after the production URL and secret are available. Never expose the secret in browser code.

## WordPress companion plugin

The installable plugin is in `wordpress-plugin/infonits-agent-connector`. It reports only WordPress/PHP versions, pending plugin and theme update counts, and debug-mode status. Requests require a five-minute HMAC signature using `INFONITS_CONNECTOR_SECRET`; the plugin never returns users, passwords, content, database credentials, or private keys.

Zip the plugin folder, upload it through WordPress → Plugins → Add New, activate it, and save the same connector secret under Settings → Infonits Agent. Then enable `wordpress_connector_enabled` for that website in Supabase.

## Production connection checklist

1. Set `ADMIN_EMAIL` and `ADMIN_NAME` for the single CEO administrator.
2. Apply all Supabase migrations in filename order, then run `supabase/seed.sql` once.
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `INFONITS_ORGANIZATION_ID`.
4. Generate different long random values for `MONITORING_CRON_SECRET` and `INFONITS_CONNECTOR_SECRET`.
5. Set `LIVE_MONITORING_ENABLED=true` only after every registered website is approved for monitoring.
6. Configure the daily scheduler and verify one stored check before relying on alerts.

## AI and approvals

Add `AI_GATEWAY_API_KEY` locally. Vercel deployments can use workload identity. The default model is `openai/gpt-5.6-luna`; override it with `AI_MODEL`.

The first version's external-action tool is intentionally non-operative even after approval: it only queues a future connector. Before connecting real email, CMS, or billing APIs, persist approvals server-side and bind every decision to the exact tool call and payload.

## Monitoring safety

The monitor accepts registered site IDs, not arbitrary URLs. Local mode returns deterministic results. Set `LIVE_MONITORING_ENABLED=true` only when the runtime is allowed to contact client sites. Live checks use HTTPS, a ten-second timeout, bounded batches, and read-only requests.

For higher-volume production monitoring, move checks to a scheduled worker/queue, add DNS-level private-network protection, persist every result to `website_checks`, and alert through an approval-aware notification tool.

## Verification

```bash
npm run lint
npm run build
npm test
```
