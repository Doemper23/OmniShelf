-- Shared series catalogue: one row per TVmaze show, refreshed on a schedule by the `catalog` function.
-- Row level security is on with no policies: only the Edge Function (service role) reads or writes it.
create table public.catalog_shows (
  tvmaze_id bigint primary key,
  name text,
  status text,
  episodes jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now(),
  next_refresh_at timestamptz not null default now(),
  last_requested_at timestamptz not null default now()
);
create index catalog_shows_due on public.catalog_shows (next_refresh_at);
alter table public.catalog_shows enable row level security;

-- Expired cache rows are dropped nightly so api_cache does not grow without bound.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('catalog-cache-cleanup', '17 3 * * *', $$delete from public.api_cache where expires_at < now() - interval '1 day'$$);
