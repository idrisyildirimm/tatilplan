-- TripCrew: authorization helpers, RPCs, triggers, RLS

-- ───────────── helpers ─────────────
create function public.is_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m join public.profiles p on p.id = m.user_id
    where m.group_id = gid and m.user_id = auth.uid() and not p.is_suspended)
$$;
create function public.is_group_admin(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(gid) and exists (
    select 1 from public.group_members where group_id = gid and user_id = auth.uid() and role = 'admin')
$$;
create function public.trip_group(tid uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select group_id from public.trips where id = tid $$;
create function public.can_trip(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_member(public.trip_group(tid)) $$;
create function public.is_trip_admin(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_group_admin(public.trip_group(tid)) $$;
create function public.shares_group(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members a join public.group_members b using (group_id)
    where a.user_id = auth.uid() and b.user_id = uid and public.is_member(a.group_id))
$$;
create function public.expense_visible(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.expenses e where e.id = eid and public.can_trip(e.trip_id)
    and (not e.is_personal or e.created_by = auth.uid()))
$$;
create function public.expense_editable(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.expenses e where e.id = eid and public.can_trip(e.trip_id)
    and (e.created_by = auth.uid() or (not e.is_personal and public.is_trip_admin(e.trip_id))))
$$;
create function public.owns_document(did uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d where d.id = did and d.owner_id = auth.uid() and public.is_member(d.group_id))
$$;
create function public.can_read_document(did uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d where d.id = did and public.is_member(d.group_id) and (
    d.owner_id = auth.uid() or d.visibility = 'group'
    or (d.visibility = 'selected' and exists (select 1 from public.document_shares s where s.document_id = d.id and s.user_id = auth.uid()))))
$$;
create function public.can_see_poll_voters(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.polls p where p.id = pid and not p.anonymous and public.is_member(p.group_id))
$$;
create function public.can_read_storage_document(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d where d.path = p and public.can_read_document(d.id))
$$;
create function public.owns_storage_document(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d where d.path = p and d.owner_id = auth.uid() and public.is_member(d.group_id))
$$;
create function public.try_uuid(t text) returns uuid language plpgsql immutable set search_path = '' as $$
begin return t::uuid; exception when others then return null; end $$;

-- ───────────── account lifecycle ─────────────
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select value = 'false'::jsonb from public.app_settings where key = 'signups_enabled'), false) then
    raise exception 'signups_disabled';
  end if;
  insert into public.profiles (id, full_name, avatar_url, locale) values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data->>'full_name',''), new.raw_user_meta_data->>'name', split_part(coalesce(new.email,''),'@',1)), 120),
    new.raw_user_meta_data->>'avatar_url',
    case when new.raw_user_meta_data->>'locale' = 'en' then 'en' else 'tr' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- every member is automatically a traveler
create function public.sync_member_traveler() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.travelers (group_id, user_id, name)
  select new.group_id, new.user_id, coalesce(nullif(p.full_name,''),'?') from public.profiles p where p.id = new.user_id
  on conflict (group_id, user_id) do nothing;
  return new;
end $$;
create trigger member_traveler after insert on public.group_members for each row execute function public.sync_member_traveler();

create function public.sync_traveler_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin update public.travelers set name = new.full_name where user_id = new.id and new.full_name <> ''; return new; end $$;
create trigger profile_name_sync after update of full_name on public.profiles for each row execute function public.sync_traveler_name();

-- a group with members always keeps an admin (unless the group or account itself is being deleted)
create function public.keep_group_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin')
     and exists (select 1 from public.groups where id = old.group_id)
     and exists (select 1 from public.profiles where id = old.user_id)
     and not exists (select 1 from public.group_members where group_id = old.group_id and user_id <> old.user_id and role = 'admin')
     and (tg_op = 'UPDATE' or exists (select 1 from public.group_members where group_id = old.group_id and user_id <> old.user_id)) then
    raise exception 'last_admin';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger keep_admin before update or delete on public.group_members for each row execute function public.keep_group_admin();

-- ───────────── tenant consistency ─────────────
create function public.check_traveler_tenant() returns trigger
language plpgsql security definer set search_path = '' as $$
declare col text; tid uuid; g uuid := public.trip_group(new.trip_id);
begin
  foreach col in array tg_argv loop
    tid := (to_jsonb(new)->>col)::uuid;
    if tid is not null and not exists (select 1 from public.travelers where id = tid and group_id = g) then
      raise exception 'traveler_not_in_group';
    end if;
  end loop;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['trip_participants','room_guests','transport_passengers','activity_participants','expense_shares'] loop
    execute format('create trigger tenant_check before insert or update on public.%I for each row execute function public.check_traveler_tenant(''traveler_id'')', t);
  end loop;
end $$;
create trigger tenant_check before insert or update on public.expenses for each row execute function public.check_traveler_tenant('paid_by');
create trigger tenant_check before insert or update on public.payments for each row execute function public.check_traveler_tenant('responsible_id');
create trigger tenant_check before insert or update on public.settlements for each row execute function public.check_traveler_tenant('from_traveler','to_traveler');

create function public.check_group_links() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.trip_id is not null and public.trip_group(new.trip_id) is distinct from new.group_id then raise exception 'trip_not_in_group'; end if;
  return new;
end $$;
create trigger link_check before insert or update on public.announcements for each row execute function public.check_group_links();
create trigger link_check before insert or update on public.polls for each row execute function public.check_group_links();
create trigger link_check before insert or update on public.documents for each row execute function public.check_group_links();

create function public.check_document_refs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.hotel_id is not null and not exists (select 1 from public.hotels where id = new.hotel_id and trip_id = new.trip_id))
  or (new.transport_id is not null and not exists (select 1 from public.transports where id = new.transport_id and trip_id = new.trip_id))
  or (new.expense_id is not null and not exists (select 1 from public.expenses where id = new.expense_id and trip_id = new.trip_id))
  or (new.settlement_id is not null and not exists (select 1 from public.settlements where id = new.settlement_id and trip_id = new.trip_id))
  then raise exception 'reference_not_in_trip'; end if;
  return new;
end $$;
create trigger ref_check before insert or update on public.documents for each row execute function public.check_document_refs();

create function public.check_member_ref() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g uuid; u uuid;
begin
  if tg_table_name = 'tasks' then g := public.trip_group(new.trip_id); u := (to_jsonb(new)->>'assignee')::uuid;
  else select group_id into g from public.documents where id = (to_jsonb(new)->>'document_id')::uuid; u := (to_jsonb(new)->>'user_id')::uuid; end if;
  if u is not null and (tg_op = 'INSERT' or (to_jsonb(new)->>'assignee') is distinct from (to_jsonb(old)->>'assignee'))
     and not exists (select 1 from public.group_members where group_id = g and user_id = u) then raise exception 'user_not_in_group'; end if;
  return new;
end $$;
create trigger member_check before insert or update on public.tasks for each row execute function public.check_member_ref();
create trigger member_check before insert or update on public.document_shares for each row execute function public.check_member_ref();

-- plan limits (null = unlimited)
create function public.enforce_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lim int; n int;
begin
  if tg_table_name = 'trips' then
    select p.max_trips into lim from public.groups g join public.plans p on p.id = g.plan_id where g.id = new.group_id;
    select count(*) into n from public.trips where group_id = new.group_id;
  else
    select p.max_members into lim from public.groups g join public.plans p on p.id = g.plan_id where g.id = new.group_id;
    select count(*) into n from public.group_members where group_id = new.group_id;
  end if;
  if lim is not null and n >= lim then raise exception 'plan_limit_reached'; end if;
  return new;
end $$;
create trigger plan_limit before insert on public.trips for each row execute function public.enforce_plan();
create trigger plan_limit before insert on public.group_members for each row execute function public.enforce_plan();

-- authorship and tenant never change after insert (FK "set null" may still clear them)
create function public.lock_owner() returns trigger language plpgsql set search_path = '' as $$
declare o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); k text;
begin
  foreach k in array array['group_id','trip_id','created_by','owner_id','user_id'] loop
    if o ? k and (n->>k) is distinct from (o->>k) and ((n->>k) is not null or k in ('group_id','trip_id')) then raise exception 'immutable_column: %', k; end if;
  end loop;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['trips','announcements','trip_destinations','hotels','rooms','transports','places','activities','payments','expenses','settlements','polls','tasks','documents','travelers','parties'] loop
    execute format('create trigger lock_owner before update on public.%I for each row execute function public.lock_owner()', t);
  end loop;
end $$;

-- ───────────── RPCs ─────────────
create function public.create_group(p_name text, p_description text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if auth.uid() is null or exists (select 1 from public.profiles where id = auth.uid() and is_suspended) then raise exception 'not_allowed'; end if;
  insert into public.groups (name, description, created_by) values (trim(p_name), coalesce(p_description,''), auth.uid()) returning id into gid;
  insert into public.group_members (group_id, user_id, role) values (gid, auth.uid(), 'admin');
  return gid;
end $$;

create function public.invite_preview(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('group_id', case when public.is_member(g.id) then g.id end, 'name', g.name, 'description', g.description, 'cover_url', g.cover_url,
    'members', (select count(*) from public.group_members where group_id = g.id), 'already_member', public.is_member(g.id))
  from public.group_invites i join public.groups g on g.id = i.group_id
  where i.code = p_code and not i.revoked and i.expires_at > now() and (i.max_uses is null or i.uses < i.max_uses)
$$;

create function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.group_invites;
begin
  if auth.uid() is null or exists (select 1 from public.profiles where id = auth.uid() and is_suspended) then raise exception 'not_allowed'; end if;
  select * into inv from public.group_invites where code = p_code for update;
  if inv.id is null or inv.revoked or inv.expires_at <= now() then raise exception 'invite_invalid'; end if;
  if exists (select 1 from public.group_members where group_id = inv.group_id and user_id = auth.uid()) then return inv.group_id; end if;
  if inv.max_uses is not null and inv.uses >= inv.max_uses then raise exception 'invite_invalid'; end if;
  insert into public.group_members (group_id, user_id) values (inv.group_id, auth.uid());
  update public.group_invites set uses = uses + 1 where id = inv.id;
  return inv.group_id;
end $$;

-- security invoker: RLS decides what is allowed, the function only makes it atomic
create function public.create_trip(p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare tid uuid := gen_random_uuid(); d jsonb; i int := 0;
begin
  insert into public.trips (id, group_id, name, description, cover_url, cover_credit, start_date, end_date, timezone, budget, currency)
  values (tid, (p->>'group_id')::uuid, p->>'name', coalesce(p->>'description',''), p->>'cover_url', p->>'cover_credit',
    (p->>'start_date')::date, (p->>'end_date')::date, coalesce(p->>'timezone','Europe/Istanbul'),
    coalesce((p->>'budget')::numeric,0), coalesce(p->>'currency','TRY'));
  for d in select * from jsonb_array_elements(coalesce(p->'destinations','[]')) loop
    insert into public.trip_destinations (trip_id, country_code, country, city, lat, lng, position)
    values (tid, d->>'country_code', coalesce(d->>'country',''), d->>'city', (d->>'lat')::float8, (d->>'lng')::float8, i);
    i := i + 1;
  end loop;
  insert into public.trip_participants (trip_id, traveler_id)
  select tid, x::uuid from jsonb_array_elements_text(coalesce(p->'travelers','[]')) x;
  return tid;
end $$;

-- insert or update an expense together with its shares; totals are verified by the deferred triggers below
create function public.save_expense(p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare eid uuid := (p->>'id')::uuid; tid uuid := (p->>'trip_id')::uuid; base numeric(14,2); tcur text; r numeric; personal boolean := coalesce((p->>'is_personal')::boolean,false);
begin
  select currency into tcur from public.trips where id = tid;
  if tcur is null then raise exception 'trip_not_found'; end if;
  r := case when p->>'currency' = tcur then 1 else round((p->>'rate')::numeric, 8) end;
  if r is null or r <= 0 then raise exception 'rate_required'; end if;
  base := round((p->>'amount')::numeric * r, 2);
  if eid is null then
    insert into public.expenses (trip_id, payment_id, title, payee, category, amount, currency, rate, amount_base, spent_on, paid_by, is_personal, split_mode, note)
    values (tid, (p->>'payment_id')::uuid, p->>'title', coalesce(p->>'payee',''), coalesce(p->>'category','other'),
      (p->>'amount')::numeric, p->>'currency', r, base, coalesce((p->>'spent_on')::date, current_date), (p->>'paid_by')::uuid,
      personal, coalesce(p->>'split_mode','equal'), coalesce(p->>'note','')) returning id into eid;
  else
    update public.expenses set payment_id = (p->>'payment_id')::uuid, title = p->>'title', payee = coalesce(p->>'payee',''), category = coalesce(p->>'category','other'),
      amount = (p->>'amount')::numeric, currency = p->>'currency', rate = r, amount_base = base, spent_on = coalesce((p->>'spent_on')::date, spent_on),
      paid_by = (p->>'paid_by')::uuid, is_personal = personal, split_mode = coalesce(p->>'split_mode','equal'), note = coalesce(p->>'note','')
    where id = eid and trip_id = tid;
    if not found then raise exception 'not_allowed'; end if;
    delete from public.expense_shares where expense_id = eid;
  end if;
  if not personal then
    insert into public.expense_shares (expense_id, trip_id, traveler_id, amount_base)
    select eid, tid, (s->>'traveler_id')::uuid, (s->>'amount')::numeric from jsonb_array_elements(coalesce(p->'shares','[]')) s;
  end if;
  return eid;
end $$;

create function public.check_expense_total() returns trigger
language plpgsql security definer set search_path = '' as $$
declare eid uuid; e public.expenses; s numeric; paid numeric; due numeric; cur text;
begin
  if tg_table_name = 'expenses' then eid := new.id; elsif tg_op = 'DELETE' then eid := old.expense_id; else eid := new.expense_id; end if;
  select * into e from public.expenses where id = eid;
  if e.id is null then return null; end if;
  select coalesce(sum(amount_base),0) into s from public.expense_shares where expense_id = eid;
  if (e.is_personal and s <> 0) or (not e.is_personal and s <> e.amount_base) then raise exception 'shares_mismatch'; end if;
  if e.amount_base <> round(e.amount * e.rate, 2) then raise exception 'rate_mismatch'; end if;
  if e.payment_id is not null then
    select amount, currency into due, cur from public.payments where id = e.payment_id for update;
    select sum(amount) into paid from public.expenses where payment_id = e.payment_id;
    if cur <> e.currency then raise exception 'payment_currency_mismatch'; end if;
    if paid > due then raise exception 'overpayment'; end if;
  end if;
  return null;
end $$;
create constraint trigger expense_total after insert or update on public.expenses deferrable initially deferred for each row execute function public.check_expense_total();
create constraint trigger share_total after insert or update or delete on public.expense_shares deferrable initially deferred for each row execute function public.check_expense_total();

create function public.check_payment_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare paid numeric;
begin
  select coalesce(sum(amount),0) into paid from public.expenses where payment_id = new.id;
  if paid > new.amount then raise exception 'overpayment'; end if;
  if paid > 0 and new.currency <> old.currency then raise exception 'payment_currency_mismatch'; end if;
  return new;
end $$;
create trigger payment_edit before update on public.payments for each row execute function public.check_payment_edit();

-- the trip currency is the unit of every stored amount_base
create function public.check_trip_currency() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.currency <> old.currency and (exists (select 1 from public.expenses where trip_id = new.id) or exists (select 1 from public.settlements where trip_id = new.id)) then raise exception 'currency_locked'; end if;
  return new;
end $$;
create trigger trip_currency before update on public.trips for each row execute function public.check_trip_currency();

-- the receiving side confirms; an admin may do it when the receiver has no account
create function public.respond_settlement(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.settlements; rcv public.travelers; me uuid := auth.uid();
begin
  select * into s from public.settlements where id = p_id for update;
  if s.id is null or not public.can_trip(s.trip_id) then raise exception 'not_allowed'; end if;
  if s.status <> 'pending' then raise exception 'already_answered'; end if;
  select * into rcv from public.travelers where id = s.to_traveler;
  if (coalesce(rcv.user_id = me, false)
    or exists (select 1 from public.travelers t where t.user_id = me and t.group_id = rcv.group_id and t.party_id = rcv.party_id and t.id <> s.from_traveler)
    or (rcv.user_id is null and public.is_trip_admin(s.trip_id))) is not true then raise exception 'not_allowed'; end if;
  update public.settlements set status = case when p_accept then 'confirmed' else 'rejected' end, responded_by = me, responded_at = now() where id = p_id;
end $$;

create function public.create_poll(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid; gid uuid := (p->>'group_id')::uuid; o jsonb; i int := 0;
begin
  if not public.is_member(gid) then raise exception 'not_allowed'; end if;
  if jsonb_array_length(coalesce(p->'options','[]')) not between 2 and 20 then raise exception 'options_required'; end if;
  insert into public.polls (group_id, trip_id, kind, question, anonymous, multiple, closes_at, created_by)
  values (gid, (p->>'trip_id')::uuid, coalesce(p->>'kind','custom'), p->>'question', coalesce((p->>'anonymous')::boolean,false),
    coalesce((p->>'multiple')::boolean,false), (p->>'closes_at')::timestamptz, auth.uid()) returning id into pid;
  for o in select * from jsonb_array_elements(p->'options') loop
    insert into public.poll_options (poll_id, group_id, label, detail, ref_id, position) values (pid, gid, o->>'label', coalesce(o->>'detail',''), (o->>'ref_id')::uuid, i);
    i := i + 1;
  end loop;
  return pid;
end $$;

create function public.cast_vote(p_poll uuid, p_options uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare pl public.polls;
begin
  select * into pl from public.polls where id = p_poll for update;
  if pl.id is null or not public.is_member(pl.group_id) then raise exception 'not_allowed'; end if;
  if pl.closed or (pl.closes_at is not null and pl.closes_at <= now()) then raise exception 'poll_closed'; end if;
  if not pl.multiple and cardinality(p_options) > 1 then raise exception 'single_choice'; end if;
  delete from public.poll_votes where poll_id = p_poll and user_id = auth.uid();
  insert into public.poll_votes (poll_id, option_id, user_id) select p_poll, o, auth.uid() from (select distinct unnest(p_options) o) x;
  update public.poll_options o set vote_count = (select count(*) from public.poll_votes v where v.option_id = o.id) where o.poll_id = p_poll;
  update public.polls set voter_count = (select count(distinct user_id) from public.poll_votes where poll_id = p_poll) where id = p_poll;
end $$;

-- ───────────── notifications ─────────────
create function public.notify_group(gid uuid, tid uuid, ntype text, d jsonb, l text, skip uuid, dedupe text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, group_id, trip_id, type, data, link, dedupe_key)
  select m.user_id, gid, tid, ntype, d, l, dedupe from public.group_members m where m.group_id = gid and m.user_id is distinct from skip
  on conflict (user_id, dedupe_key) do nothing
$$;

create function public.on_notify_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.trips; a public.travelers; b public.travelers;
begin
  if tg_table_name = 'announcements' then
    perform public.notify_group(new.group_id, new.trip_id, 'announcement', jsonb_build_object('title', new.title), '/app/groups/'||new.group_id||'?tab=announcements', new.created_by);
  elsif tg_table_name = 'polls' then
    perform public.notify_group(new.group_id, new.trip_id, 'poll', jsonb_build_object('title', new.question), case when new.trip_id is null then '/app/groups/'||new.group_id||'?tab=polls' else '/app/trips/'||new.trip_id||'/polls' end, new.created_by);
  elsif tg_table_name = 'trips' then
    if tg_op = 'INSERT' then
      perform public.notify_group(new.group_id, new.id, 'trip_new', jsonb_build_object('title', new.name), '/app/trips/'||new.id, new.created_by);
    elsif (new.start_date, new.end_date, new.status) is distinct from (old.start_date, old.end_date, old.status) then
      perform public.notify_group(new.group_id, new.id, 'trip_changed', jsonb_build_object('title', new.name), '/app/trips/'||new.id, auth.uid());
    end if;
  elsif tg_table_name = 'activities' then
    if tg_op = 'DELETE' then select * into t from public.trips where id = old.trip_id; else select * into t from public.trips where id = new.trip_id; end if;
    if t.id is null then return null; end if;   -- the trip itself is being deleted
    if tg_op = 'UPDATE' then
      if (new.day, new.start_time, new.end_time, new.title, new.place_name) is not distinct from (old.day, old.start_time, old.end_time, old.title, old.place_name) then return null; end if;
    end if;
    -- at most one programme notification per person, trip and hour, so bulk edits do not spam
    perform public.notify_group(t.group_id, t.id, 'program', jsonb_build_object('title', t.name), '/app/trips/'||t.id||'/program', auth.uid(),
      'program:'||t.id||':'||to_char(now(),'YYYYMMDDHH24'));
  elsif tg_table_name = 'settlements' then
    select * into t from public.trips where id = new.trip_id;
    select * into a from public.travelers where id = new.from_traveler;
    select * into b from public.travelers where id = new.to_traveler;
    if tg_op = 'INSERT' then
      if b.user_id is not null then
        insert into public.notifications (user_id, group_id, trip_id, type, data, link)
        values (b.user_id, t.group_id, t.id, 'settlement', jsonb_build_object('name', a.name, 'amount', new.amount, 'currency', t.currency), '/app/trips/'||t.id||'/finance?tab=debts');
      end if;
    elsif new.status <> old.status and a.user_id is not null then
      insert into public.notifications (user_id, group_id, trip_id, type, data, link)
      values (a.user_id, t.group_id, t.id, 'settlement_'||new.status, jsonb_build_object('name', b.name, 'amount', new.amount, 'currency', t.currency), '/app/trips/'||t.id||'/finance?tab=debts');
    end if;
  elsif tg_table_name = 'tasks' then
    if new.assignee is null or new.assignee is not distinct from auth.uid() then return null; end if;
    if tg_op = 'UPDATE' then if new.assignee is not distinct from old.assignee then return null; end if; end if;
    insert into public.notifications (user_id, group_id, trip_id, type, data, link)
    values (new.assignee, public.trip_group(new.trip_id), new.trip_id, 'task', jsonb_build_object('title', new.title), '/app/trips/'||new.trip_id||'/tasks');
  end if;
  return null;
end $$;
create trigger notify after insert on public.announcements for each row execute function public.on_notify_event();
create trigger notify after insert on public.polls for each row execute function public.on_notify_event();
create trigger notify after insert or update on public.trips for each row execute function public.on_notify_event();
create trigger notify after insert or update or delete on public.activities for each row execute function public.on_notify_event();
create trigger notify after insert or update on public.settlements for each row execute function public.on_notify_event();
create trigger notify after insert or update on public.tasks for each row execute function public.on_notify_event();

-- called by /api/cron with the service role; safe to run as often as you like (deduplicated)
create function public.generate_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; before_count bigint; after_count bigint;
begin
  select count(*) into before_count from public.notifications;
  for r in select t.*, t.start_date - (now() at time zone t.timezone)::date as days from public.trips t
           where t.status <> 'cancelled' and t.start_date - (now() at time zone t.timezone)::date between 0 and 30 loop
    if r.days in (30,14,7,3,1,0) then
      perform public.notify_group(r.group_id, r.id, 'trip_soon', jsonb_build_object('title', r.name, 'days', r.days), '/app/trips/'||r.id, null, 'trip_soon:'||r.id||':'||r.start_date||':'||r.days);
    end if;
    if r.days <= 14 and (
      exists (select 1 from public.transports x where x.trip_id = r.id and x.status = 'booked' and x.kind in ('flight','bus','train','ferry') and not exists (select 1 from public.documents d where d.transport_id = x.id))
      or exists (select 1 from public.hotels h where h.trip_id = r.id and h.status = 'booked' and not exists (select 1 from public.documents d where d.hotel_id = h.id))) then
      perform public.notify_group(r.group_id, r.id, 'docs_missing', jsonb_build_object('title', r.name), '/app/trips/'||r.id||'/documents', null, 'docs:'||r.id||':'||(r.days/7));
    end if;
  end loop;

  for r in select p.*, t.group_id, p.due_on - (now() at time zone t.timezone)::date as days, tr.user_id as responsible_user,
             p.amount - coalesce((select sum(e.amount) from public.expenses e where e.payment_id = p.id),0) as remaining
           from public.payments p join public.trips t on t.id = p.trip_id left join public.travelers tr on tr.id = p.responsible_id
           where p.due_on is not null and t.status <> 'cancelled' and p.due_on - (now() at time zone t.timezone)::date between -30 and 7 loop
    if r.remaining > 0 and (r.days in (7,3,1,0) or (r.days < 0 and (-r.days) % 3 = 1)) then
      if r.responsible_user is not null then
        insert into public.notifications (user_id, group_id, trip_id, type, data, link, dedupe_key)
        values (r.responsible_user, r.group_id, r.trip_id, case when r.days < 0 then 'payment_overdue' else 'payment_due' end,
          jsonb_build_object('title', r.title, 'amount', r.remaining, 'currency', r.currency, 'days', abs(r.days)), '/app/trips/'||r.trip_id||'/finance?tab=payments', 'pay:'||r.id||':'||r.due_on||':'||r.days)
        on conflict (user_id, dedupe_key) do nothing;
      else
        perform public.notify_group(r.group_id, r.trip_id, case when r.days < 0 then 'payment_overdue' else 'payment_due' end,
          jsonb_build_object('title', r.title, 'amount', r.remaining, 'currency', r.currency, 'days', abs(r.days)), '/app/trips/'||r.trip_id||'/finance?tab=payments', null, 'pay:'||r.id||':'||r.due_on||':'||r.days);
      end if;
    end if;
  end loop;

  for r in select x.*, t.group_id from public.transports x join public.trips t on t.id = x.trip_id
           where x.status <> 'cancelled' and t.status <> 'cancelled' and x.depart_at between (now() at time zone t.timezone) and (now() at time zone t.timezone) + interval '24 hours' loop
    perform public.notify_group(r.group_id, r.trip_id, 'transport', jsonb_build_object('kind', r.kind, 'from', r.from_place, 'to', r.to_place, 'at', to_char(r.depart_at,'YYYY-MM-DD"T"HH24:MI')), '/app/trips/'||r.trip_id||'/transport', null, 'tr:'||r.id||':'||r.depart_at);
  end loop;
  for r in select h.*, t.group_id from public.hotels h join public.trips t on t.id = h.trip_id
           where h.status = 'booked' and t.status <> 'cancelled' and h.check_in - (now() at time zone t.timezone)::date in (0,1) loop
    perform public.notify_group(r.group_id, r.trip_id, 'hotel', jsonb_build_object('title', r.name, 'on', r.check_in), '/app/trips/'||r.trip_id||'/hotels', null, 'ho:'||r.id||':'||r.check_in);
  end loop;
  for r in select a.*, t.group_id from public.activities a join public.trips t on t.id = a.trip_id
           where a.start_time is not null and t.status <> 'cancelled' and (a.day + a.start_time) between (now() at time zone t.timezone) and (now() at time zone t.timezone) + interval '2 hours' loop
    perform public.notify_group(r.group_id, r.trip_id, 'activity', jsonb_build_object('title', r.title, 'at', to_char(r.start_time,'HH24:MI')), '/app/trips/'||r.trip_id||'/program', null, 'ac:'||r.id||':'||r.day||':'||r.start_time);
  end loop;
  select count(*) into after_count from public.notifications;
  return after_count - before_count;
end $$;
