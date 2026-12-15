-- Calendar subscription and live location sharing.

-- A secret address per person for subscribing to their trips in a phone calendar. Only its owner can read or renew it;
-- the feed route looks the token up with the service role.
create table public.calendar_feeds (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
revoke all on public.calendar_feeds from anon, authenticated;
grant select, insert, delete on public.calendar_feeds to authenticated;
grant all on public.calendar_feeds to service_role;
create policy own on public.calendar_feeds for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Where someone is during a trip. Opt-in, one row per person and trip, visible to that trip's group only and only until it expires.
create table public.live_locations (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy real check (accuracy is null or accuracy >= 0),
  updated_at timestamptz not null default now(),
  until timestamptz not null,
  primary key (trip_id, user_id)
);
create index on public.live_locations(until);
alter table public.live_locations enable row level security;
revoke all on public.live_locations from anon, authenticated;
grant select, insert, update, delete on public.live_locations to authenticated;
grant all on public.live_locations to service_role;
create policy see on public.live_locations for select to authenticated using (public.can_trip(trip_id) and (until > now() or user_id = auth.uid()));
create policy share on public.live_locations for insert to authenticated with check (user_id = auth.uid() and public.can_trip(trip_id));
create policy move on public.live_locations for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_trip(trip_id));
create policy stop on public.live_locations for delete to authenticated using (user_id = auth.uid());

-- sharing lasts at most 12 hours from the last update, and the server clock sets the time
create function public.live_location_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.until := least(coalesce(new.until, now() + interval '2 hours'), now() + interval '12 hours');
  return new;
end $$;
create trigger stamp before insert or update on public.live_locations for each row execute function public.live_location_stamp();

alter publication supabase_realtime add table public.live_locations;
