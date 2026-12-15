-- Group admins can add someone who already has an account by email, and every membership change is announced.

-- Returns 'added', 'already' or 'not_found'. Only admins of the group may call it, so the answer reveals nothing to strangers.
create function public.add_member_by_email(p_group uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if auth.uid() is null or not public.is_group_admin(p_group) then raise exception 'not_allowed'; end if;
  select u.id into uid from auth.users u join public.profiles p on p.id = u.id
   where lower(u.email) = lower(trim(p_email)) and u.email_confirmed_at is not null and not p.is_suspended;
  if uid is null then return 'not_found'; end if;
  if exists (select 1 from public.group_members where group_id = p_group and user_id = uid) then return 'already'; end if;
  insert into public.group_members (group_id, user_id) values (p_group, uid);
  return 'added';
end $$;
revoke all on function public.add_member_by_email(uuid, text) from public, anon;
grant execute on function public.add_member_by_email(uuid, text) to authenticated;

-- member_added / member_removed go to the person concerned, member_joined / member_left to the rest of the group.
-- Nothing is sent when the whole group is being deleted (the group row is already gone then).
create function public.on_member_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.groups; actor uuid := auth.uid(); m public.group_members := case when tg_op = 'DELETE' then old else new end;
  actor_name text; member_name text;
begin
  select * into g from public.groups where id = m.group_id;
  if g.id is null or not exists (select 1 from public.profiles where id = m.user_id) then return null; end if;
  select coalesce(nullif(full_name, ''), '?') into actor_name from public.profiles where id = actor;
  select coalesce(nullif(full_name, ''), '?') into member_name from public.profiles where id = m.user_id;
  if tg_op = 'INSERT' then
    if actor is not null and actor <> m.user_id then
      insert into public.notifications (user_id, group_id, type, data, link)
      values (m.user_id, g.id, 'member_added', jsonb_build_object('title', g.name, 'name', actor_name), '/app/groups/' || g.id);
    end if;
    insert into public.notifications (user_id, group_id, type, data, link)
    select gm.user_id, g.id, 'member_joined', jsonb_build_object('title', g.name, 'name', member_name), '/app/groups/' || g.id
    from public.group_members gm where gm.group_id = g.id and gm.user_id <> m.user_id and gm.user_id is distinct from actor;
  else
    if actor is not null and actor <> m.user_id then
      insert into public.notifications (user_id, type, data, link)
      values (m.user_id, 'member_removed', jsonb_build_object('title', g.name, 'name', actor_name), '/app/groups');
    end if;
    insert into public.notifications (user_id, group_id, type, data, link)
    select gm.user_id, g.id, 'member_left', jsonb_build_object('title', g.name, 'name', member_name, 'removed', (actor is not null and actor <> m.user_id)), '/app/groups/' || g.id
    from public.group_members gm where gm.group_id = g.id and gm.user_id <> m.user_id and gm.user_id is distinct from actor;
  end if;
  return null;
end $$;
create trigger notify_member after insert or delete on public.group_members for each row execute function public.on_member_change();
