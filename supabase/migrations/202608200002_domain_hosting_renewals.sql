drop view if exists public.sites_with_latest_check;

alter table public.sites
  add column if not exists domain_registrar text,
  add column if not exists domain_expires_at timestamptz,
  add column if not exists hosting_provider text,
  add column if not exists hosting_username text,
  add column if not exists hosting_expires_at timestamptz;

create index if not exists sites_domain_expiry_idx on public.sites (domain_expires_at) where monitoring_enabled = true;
create index if not exists sites_hosting_expiry_idx on public.sites (hosting_expires_at) where monitoring_enabled = true;

create view public.sites_with_latest_check as
select s.*, c.name as client_name, lc.http_status, lc.response_time_ms,
  lc.performance_score, lc.ssl_valid, lc.ssl_expires_at,
  lc.wordpress_rest_available, lc.checked_at as last_checked_at
from public.sites s
join public.clients c on c.id=s.client_id
left join lateral (
  select * from public.website_checks wc
  where wc.site_id=s.id order by wc.checked_at desc limit 1
) lc on true;

comment on column public.sites.hosting_username is 'Non-secret account identifier only. Never store passwords or API keys here.';
