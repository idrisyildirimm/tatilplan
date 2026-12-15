-- Trip chat with replies to plans and expenses, a shared shopping list, and copying a trip as a template.

-- ───────────── trip chat ─────────────
-- A message may belong to one trip of its group, and may answer a plan, an expense, a hotel or a place.
-- ref_label keeps what the message answered, so it still reads well after that item is deleted.
alter table public.messages
  add column trip_id uuid references public.trips(id) on delete cascade,
  add column ref_kind text check (ref_kind in ('activity','expense','hotel','place')),
  add column ref_id uuid,
  add column ref_label text check (char_length(ref_label) <= 200),
  add constraint messages_ref check ((ref_kind is null) = (ref_id is null) and (ref_kind is null or trip_id is not null));
create index on public.messages(trip_id, created_at desc) where trip_id is not null;
drop policy add on public.messages;
create policy add on public.messages for insert to authenticated
  with check (public.is_member(group_id) and user_id = auth.uid() and (trip_id is null or exists (select 1 from public.trips t where t.id = trip_id and t.group_id = messages.group_id)));

-- one chat notification per sender and conversation every 15 minutes, so a burst of messages is one ping
create function public.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text; place text; link text;
begin
  select coalesce(nullif(full_name,''), 'Biri') into who from public.profiles where id = new.user_id;
  if new.trip_id is not null then
    select name into place from public.trips where id = new.trip_id;
    link := '/app/trips/'||new.trip_id||'/chat';
  else
    select name into place from public.groups where id = new.group_id;
    link := '/app/groups/'||new.group_id||'?tab=chat';
  end if;
  perform public.notify_group(new.group_id, new.trip_id, 'chat',
    jsonb_build_object('name', who, 'title', place, 'body', left(new.body, 140), 'ref', new.ref_label), link, new.user_id,
    'chat:'||coalesce(new.trip_id, new.group_id)||':'||new.user_id||':'||floor(extract(epoch from now()) / 900)::bigint);
  return null;
end $$;
create trigger notify_message after insert on public.messages for each row execute function public.on_message();

-- ───────────── shopping list ─────────────
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  qty text not null default '' check (char_length(qty) <= 40),
  done boolean not null default false,
  done_by uuid references public.profiles(id) on delete set null,
  done_at timestamptz,
  expense_id uuid references public.expenses(id) on delete set null,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.shopping_items(trip_id, created_at);
alter table public.shopping_items enable row level security;
revoke all on public.shopping_items from anon, authenticated;
grant select, insert, update, delete on public.shopping_items to authenticated;
grant all on public.shopping_items to service_role;
create policy read on public.shopping_items for select to authenticated using (public.can_trip(trip_id));
create policy add on public.shopping_items for insert to authenticated with check (public.can_trip(trip_id) and created_by = auth.uid());
create policy edit on public.shopping_items for update to authenticated using (public.can_trip(trip_id)) with check (public.can_trip(trip_id));
create policy del on public.shopping_items for delete to authenticated using (public.can_trip(trip_id));
alter publication supabase_realtime add table public.shopping_items;

-- ───────────── copy a trip ─────────────
-- Copies the plan of a trip the caller can see into a group the caller belongs to, moved to new dates:
-- cities, programme (days shifted, nothing past the new end), saved places, category budgets and open shared tasks.
-- Bookings, money, documents and photos stay with the original. Runs with the caller's rights, so RLS applies throughout.
create function public.copy_trip(src uuid, target_group uuid, new_start date, new_name text) returns uuid
language plpgsql set search_path = '' as $$
declare s public.trips; tid uuid := gen_random_uuid(); shift int; new_end date;
begin
  select * into s from public.trips where id = src;
  if s.id is null then raise exception 'not_found'; end if;
  if not public.is_member(target_group) then raise exception 'not_member'; end if;
  shift := new_start - s.start_date; new_end := s.end_date + shift;
  insert into public.trips (id, group_id, name, description, cover_url, cover_credit, start_date, end_date, timezone, budget, currency, emergency_info)
  values (tid, target_group, left(coalesce(nullif(trim(new_name),''), s.name), 120), s.description, s.cover_url, s.cover_credit, new_start, new_end, s.timezone, s.budget, s.currency, s.emergency_info);
  insert into public.trip_destinations (trip_id, country_code, country, city, lat, lng, position, status)
  select tid, country_code, country, city, lat, lng, position, status from public.trip_destinations where trip_id = src;
  insert into public.trip_participants (trip_id, traveler_id)
  select tid, x.id from public.travelers x where x.group_id = target_group
    and (target_group <> s.group_id or exists (select 1 from public.trip_participants p where p.trip_id = src and p.traveler_id = x.id));
  insert into public.places (trip_id, source, source_id, source_url, name, category, address, lat, lng, opening_hours, price_range, rating, rating_count, website, booking_url, phone, photo_url, photo_credit, notes)
  select tid, source, source_id, source_url, name, category, address, lat, lng, opening_hours, price_range, rating, rating_count, website, booking_url, phone, photo_url, photo_credit, notes from public.places where trip_id = src;
  insert into public.activities (trip_id, day, start_time, end_time, title, category, place_name, address, lat, lng, cost, cost_is_estimate, currency, reservation_url, travel_minutes, notes, position, source)
  select tid, day + shift, start_time, end_time, title, category, place_name, address, lat, lng, cost, cost_is_estimate, currency, reservation_url, travel_minutes, notes, position, source
  from public.activities where trip_id = src and day + shift <= new_end;
  insert into public.trip_budgets (trip_id, category, amount) select tid, category, amount from public.trip_budgets where trip_id = src;
  insert into public.tasks (trip_id, title, kind, scope) select tid, title, kind, 'shared' from public.tasks where trip_id = src and scope = 'shared';
  return tid;
end $$;
revoke all on function public.copy_trip(uuid, uuid, date, text) from public, anon;
grant execute on function public.copy_trip(uuid, uuid, date, text) to authenticated;
