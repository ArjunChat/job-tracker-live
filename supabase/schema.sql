-- Job Tracker Live: database schema
-- Run this once in Supabase: SQL Editor > New query > paste > Run.

create extension if not exists pgcrypto;

-- One row per person: their search settings and refresh time
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  description text default '',
  industry text default '',
  roles text[] default '{}',
  location text default '',
  arrangement text default '',
  level text default '',
  job_types text[] default '{fulltime,internship}',
  posted_within_days int default 30 check (posted_within_days between 1 and 60),
  weekly_goal int default 5 check (weekly_goal between 1 and 50),
  onboarded boolean default false,
  last_refreshed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Jobs found for each person (refreshed daily, on login and on demand)
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null,                 -- 'adzuna' | 'jsearch'
  external_id text not null,
  title text not null,
  company text default '',
  location text default '',
  is_remote boolean default false,
  url text not null,
  posted_at timestamptz,
  job_type text default '',
  salary text default '',
  description text default '',
  score int default 0,
  fit text default '',
  why text default '',
  link_status text default 'unverified', -- 'ok' | 'unverified'
  hidden boolean default false,
  first_seen timestamptz default now(),
  last_seen timestamptz default now(),
  unique (user_id, source, external_id)
);
create index if not exists jobs_user_score on public.jobs (user_id, score desc);

-- Applications the person is tracking
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  company text not null,
  role text not null,
  url text default '',
  location text default '',
  stage text not null default 'Saved' check (stage in ('Saved','Applied','Interview','Offer','Closed')),
  result text default '',               -- for Closed: Rejected | Withdrew | No response | Declined offer
  applied_on date,
  deadline date,
  interview_at timestamptz,
  interview_type text default '',
  follow_up_on date,
  notes text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists applications_user on public.applications (user_id, updated_at desc);

-- Row level security: everyone sees and changes only their own rows
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own jobs" on public.jobs;
create policy "own jobs" on public.jobs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own applications" on public.applications;
create policy "own applications" on public.applications for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Keep updated_at current
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists applications_touch on public.applications;
create trigger applications_touch before update on public.applications for each row execute function public.touch_updated_at();

-- Added Nov 2026: contacts and other per-application extras
alter table public.applications add column if not exists extra jsonb default '{}'::jsonb;
