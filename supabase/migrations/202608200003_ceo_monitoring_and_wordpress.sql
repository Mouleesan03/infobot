alter table public.issues drop constraint if exists issues_category_check;
alter table public.issues add constraint issues_category_check check (category in ('uptime','ssl','performance','http','wordpress','domain','hosting'));

drop view if exists public.sites_with_latest_check;

alter table public.sites
  add column if not exists domain_auto_renew boolean not null default false,
  add column if not exists hosting_auto_renew boolean not null default false,
  add column if not exists renewal_owner text,
  add column if not exists detected_platform text,
  add column if not exists wordpress_connector_enabled boolean not null default false,
  add column if not exists wordpress_connector_last_seen_at timestamptz;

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

create table if not exists public.renewal_alerts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  kind text not null check (kind in ('domain','hosting')),
  expires_at timestamptz not null,
  days_remaining integer not null,
  severity public.issue_severity not null,
  status text not null default 'open' check (status in ('open','acknowledged','snoozed','resolved')),
  snoozed_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id,kind,expires_at)
);

create index if not exists renewal_alerts_open_idx on public.renewal_alerts (organization_id,days_remaining) where status='open';
alter table public.renewal_alerts enable row level security;
create policy "members read renewal alerts" on public.renewal_alerts for select using (organization_id=public.current_organization_id());

create or replace function public.refresh_renewal_alerts() returns integer
language plpgsql security definer set search_path=public as $$
declare changed integer := 0; affected integer := 0;
begin
  insert into public.renewal_alerts (organization_id,site_id,kind,expires_at,days_remaining,severity)
  select organization_id,id,'domain',domain_expires_at,ceil(extract(epoch from (domain_expires_at-now()))/86400)::integer,
    case when domain_expires_at<now() then 'critical'::public.issue_severity when domain_expires_at<=now()+interval '14 days' then 'high'::public.issue_severity when domain_expires_at<=now()+interval '30 days' then 'medium'::public.issue_severity else 'low'::public.issue_severity end
  from public.sites where monitoring_enabled and domain_expires_at is not null and domain_expires_at<=now()+interval '60 days'
  on conflict (site_id,kind,expires_at) do update set days_remaining=excluded.days_remaining,severity=excluded.severity,updated_at=now();
  get diagnostics changed = row_count;

  insert into public.renewal_alerts (organization_id,site_id,kind,expires_at,days_remaining,severity)
  select organization_id,id,'hosting',hosting_expires_at,ceil(extract(epoch from (hosting_expires_at-now()))/86400)::integer,
    case when hosting_expires_at<now() then 'critical'::public.issue_severity when hosting_expires_at<=now()+interval '14 days' then 'high'::public.issue_severity when hosting_expires_at<=now()+interval '30 days' then 'medium'::public.issue_severity else 'low'::public.issue_severity end
  from public.sites where monitoring_enabled and hosting_expires_at is not null and hosting_expires_at<=now()+interval '60 days'
  on conflict (site_id,kind,expires_at) do update set days_remaining=excluded.days_remaining,severity=excluded.severity,updated_at=now();
  get diagnostics affected = row_count;
  changed := changed + affected;

  update public.renewal_alerts set status='resolved',updated_at=now() where status<>'resolved' and expires_at>now()+interval '60 days';
  return changed;
end $$;

comment on column public.sites.wordpress_connector_enabled is 'Enables signed read-only checks through the Infonits WordPress companion plugin.';
