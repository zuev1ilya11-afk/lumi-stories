-- Owner-only analytics allowlist; independent from ordinary reader entitlements.
-- The owner is provisioned separately after confirming their Telegram account.
create table public.lumi_analytics_admins (
  telegram_user_id bigint primary key check (telegram_user_id > 0),
  exclude_from_metrics boolean not null default false
);
alter table public.lumi_analytics_admins enable row level security;
revoke all on table public.lumi_analytics_admins from public, anon, authenticated, service_role;
grant select on table public.lumi_analytics_admins to service_role;
