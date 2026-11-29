-- OmniShelf initial schema.
-- Local-first design: each library entity is stored as one row with its full JSON
-- (`data`) plus a few indexed columns. The unified media model can evolve without
-- migrations; the server only needs ownership, ordering and conflict resolution.

-- ---------------------------------------------------------------------------
-- Sync helpers
-- ---------------------------------------------------------------------------

-- Last-writer-wins on the client timestamp, plus a server-side change cursor.
create or replace function public.lww_and_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- an older write arrived late: keep the newer row
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Library items (Unified Media Entity + personal state)
-- ---------------------------------------------------------------------------
create table public.library_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  data jsonb,
  category text check (category in ('movie', 'tv', 'book', 'comic', 'game', 'album', 'anime')),
  status text check (status in ('queue', 'in_progress', 'completed', 'dropped')),
  updated_at bigint not null,              -- client clock, ms
  deleted boolean not null default false,  -- tombstone so other devices learn deletions
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index library_items_cursor on public.library_items (user_id, server_updated_at);

create trigger library_items_lww
before insert or update on public.library_items
for each row execute function public.lww_and_touch();

-- ---------------------------------------------------------------------------
-- Collections: custom mixed-media lists and per-category Top 10s
-- ---------------------------------------------------------------------------
create table public.collections (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  data jsonb,
  kind text check (kind in ('list', 'top10')),
  updated_at bigint not null,
  deleted boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index collections_cursor on public.collections (user_id, server_updated_at);

create trigger collections_lww
before insert or update on public.collections
for each row execute function public.lww_and_touch();

-- ---------------------------------------------------------------------------
-- Row Level Security: a user only ever sees and writes their own rows.
-- ---------------------------------------------------------------------------
alter table public.library_items enable row level security;
alter table public.collections enable row level security;

create policy "own items: select" on public.library_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "own items: insert" on public.library_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own items: update" on public.library_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own items: delete" on public.library_items for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own collections: select" on public.collections for select to authenticated using ((select auth.uid()) = user_id);
create policy "own collections: insert" on public.collections for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own collections: update" on public.collections for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own collections: delete" on public.collections for delete to authenticated using ((select auth.uid()) = user_id);

-- Realtime: devices are notified of each other's changes (RLS applies).
alter publication supabase_realtime add table public.library_items, public.collections;

-- ---------------------------------------------------------------------------
-- Entitlements (freemium / Pro). Written only by the server (store webhook,
-- e.g. RevenueCat) with the service role; clients may read their own row.
-- ---------------------------------------------------------------------------
create table public.entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  source text,                -- 'app_store' | 'play_store' | 'promo' …
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.entitlements enable row level security;
create policy "own entitlement: select" on public.entitlements for select to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Anonymous, opt-in product analytics (GDPR). No user id, no titles: a random
-- install id and whitelisted event names. Clients can insert, never read.
-- ---------------------------------------------------------------------------
create table public.analytics_events (
  id bigint generated always as identity primary key,
  install_id uuid not null,
  event text not null check (event in ('app_open', 'search', 'item_added', 'status_changed', 'list_created', 'import_completed', 'export_completed', 'sign_in')),
  props jsonb not null default '{}' check (pg_column_size(props) < 1024),
  platform text check (platform in ('ios', 'android', 'web', 'windows', 'macos')),
  created_at timestamptz not null default now()
);
create index analytics_events_created on public.analytics_events (created_at);
alter table public.analytics_events enable row level security;
create policy "anyone can insert analytics" on public.analytics_events for insert to anon, authenticated with check (true);

-- ---------------------------------------------------------------------------
-- Server-side cache for external catalogue responses (media-proxy only;
-- RLS on with no policies = invisible to clients).
-- ---------------------------------------------------------------------------
create table public.api_cache (
  key text primary key,
  payload jsonb not null,
  expires_at timestamptz not null
);
create index api_cache_expires on public.api_cache (expires_at);
alter table public.api_cache enable row level security;
