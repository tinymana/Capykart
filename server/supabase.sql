-- CAPY KART cloud profiles (only needed when the room server uses Supabase storage).
-- Run in the Supabase SQL editor, then set SUPABASE_URL and SUPABASE_SERVICE_KEY on the server.
create table if not exists public.capykart_profiles (
  key text primary key,          -- lower-cased racer name
  name text not null,
  salt text not null,
  hash text not null,            -- scrypt(pin, salt)
  token text not null,
  profile jsonb not null,
  updated bigint not null
);
create index if not exists capykart_profiles_token on public.capykart_profiles (token);
-- Only the server (service key) touches this table; no public access.
alter table public.capykart_profiles enable row level security;

-- World records: fastest lap and fastest 3-lap race per course.
create table if not exists public.capykart_records (
  course text not null,
  kind text not null check (kind in ('lap', 'race')),
  name text not null,
  time double precision not null,
  online boolean not null default false,
  at bigint not null,
  primary key (course, kind)
);
alter table public.capykart_records enable row level security;

-- Time Trials: each racer's best run per course key, with ghost.
create table if not exists public.capykart_tt (
  course text not null,
  name text not null,
  time double precision not null,
  ghost text not null,
  at bigint not null,
  primary key (course, name)
);
create index if not exists capykart_tt_rank on public.capykart_tt (course, time);
alter table public.capykart_tt enable row level security;
