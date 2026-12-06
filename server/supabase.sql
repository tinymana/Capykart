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
