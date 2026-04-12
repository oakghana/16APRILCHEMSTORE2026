-- Provision table for RM/HOD weekly intelligence snapshots
-- Run once in Supabase SQL editor.

create table if not exists public.staff_intelligence_weekly_snapshots (
  id bigserial primary key,
  scope_user_id bigint not null,
  role_scope text not null,
  period text not null default 'weekly',
  week_start_date date not null,
  week_end_date date not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists ux_staff_intelligence_snapshot_week
  on public.staff_intelligence_weekly_snapshots(scope_user_id, role_scope, period, week_start_date);

create index if not exists ix_staff_intelligence_snapshot_user
  on public.staff_intelligence_weekly_snapshots(scope_user_id, created_at desc);

create or replace function public.set_staff_intelligence_snapshot_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_staff_intelligence_snapshot_updated_at on public.staff_intelligence_weekly_snapshots;
create trigger trg_staff_intelligence_snapshot_updated_at
before update on public.staff_intelligence_weekly_snapshots
for each row
execute function public.set_staff_intelligence_snapshot_updated_at();

-- Optional RLS (adjust to your policy model)
alter table public.staff_intelligence_weekly_snapshots enable row level security;

-- Service role can always manage snapshots
drop policy if exists "service_role_manage_staff_intelligence_snapshots"
  on public.staff_intelligence_weekly_snapshots;

create policy "service_role_manage_staff_intelligence_snapshots"
  on public.staff_intelligence_weekly_snapshots
  for all
  to service_role
  using (true)
  with check (true);
