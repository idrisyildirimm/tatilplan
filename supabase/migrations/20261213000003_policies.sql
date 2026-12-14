-- TripCrew: row level security, column privileges, storage, realtime

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;
revoke all on public.app_secrets, public.audit_log, public.notification_deliveries from authenticated;

create policy read on public.plans for select to authenticated using (true);
create policy read on public.app_settings for select to authenticated using (true);
revoke insert, update, delete on public.plans, public.app_settings from authenticated;

-- profiles: readable by people who share a group; privileged columns are not writable
create policy read on public.profiles for select to authenticated using (id = auth.uid() or public.shares_group(id));
create policy edit on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, avatar_url, phone, birth_date, locale, default_currency, preferences, emergency_name, emergency_phone, notify_email, notify_push, notify_whatsapp) on public.profiles to authenticated;

create policy read on public.groups for select to authenticated using (public.is_member(id));
create policy edit on public.groups for update to authenticated using (public.is_group_admin(id)) with check (public.is_group_admin(id));
create policy del on public.groups for delete to authenticated using (public.is_group_admin(id));
revoke insert, update on public.groups from authenticated;
grant update (name, description, cover_url) on public.groups to authenticated;

create policy read on public.group_members for select to authenticated using (public.is_member(group_id));
create policy edit on public.group_members for update to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));
create policy del on public.group_members for delete to authenticated using (user_id = auth.uid() or public.is_group_admin(group_id));
revoke insert, update on public.group_members from authenticated;
grant update (role) on public.group_members to authenticated;

create policy read on public.group_invites for select to authenticated using (public.is_group_admin(group_id));
create policy add on public.group_invites for insert to authenticated with check (public.is_group_admin(group_id) and created_by = auth.uid());
create policy edit on public.group_invites for update to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));
revoke insert, update on public.group_invites from authenticated;
grant insert (group_id, expires_at, max_uses), update (revoked) on public.group_invites to authenticated;

create policy read on public.parties for select to authenticated using (public.is_member(group_id));
create policy write on public.parties for all to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));
create policy read on public.travelers for select to authenticated using (public.is_member(group_id));
create policy write on public.travelers for all to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));
revoke insert, update on public.travelers from authenticated;
grant insert (group_id, name, kind, party_id), update (name, kind, party_id) on public.travelers to authenticated;

create policy read on public.messages for select to authenticated using (public.is_member(group_id));
create policy add on public.messages for insert to authenticated with check (public.is_member(group_id) and user_id = auth.uid());
create policy del on public.messages for delete to authenticated using (public.is_member(group_id) and (user_id = auth.uid() or public.is_group_admin(group_id)));
revoke update on public.messages from authenticated;

create policy read on public.availability for select to authenticated using (public.is_member(group_id));
create policy write on public.availability for all to authenticated using (user_id = auth.uid() and public.is_member(group_id)) with check (user_id = auth.uid() and public.is_member(group_id));

create policy read on public.announcements for select to authenticated using (public.is_member(group_id));
create policy write on public.announcements for all to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));

create policy read on public.trips for select to authenticated using (public.is_member(group_id));
create policy add on public.trips for insert to authenticated with check (public.is_member(group_id) and created_by = auth.uid());
create policy edit on public.trips for update to authenticated using (public.is_member(group_id) and (public.is_group_admin(group_id) or created_by = auth.uid())) with check (public.is_member(group_id));
create policy del on public.trips for delete to authenticated using (public.is_member(group_id) and (public.is_group_admin(group_id) or created_by = auth.uid()));

-- collaborative trip content: members read/add/edit, author or admin deletes
do $$ declare t text; begin
  foreach t in array array['trip_destinations','hotels','transports','places','activities','payments'] loop
    execute format('create policy read on public.%I for select to authenticated using (public.can_trip(trip_id))', t);
    execute format('create policy add on public.%I for insert to authenticated with check (public.can_trip(trip_id) and created_by = auth.uid())', t);
    execute format('create policy edit on public.%I for update to authenticated using (public.can_trip(trip_id)) with check (public.can_trip(trip_id))', t);
    execute format('create policy del on public.%I for delete to authenticated using (public.can_trip(trip_id) and (created_by = auth.uid() or public.is_trip_admin(trip_id)))', t);
  end loop;
  foreach t in array array['trip_participants','rooms','room_guests','transport_passengers','activity_participants','trip_budgets'] loop
    execute format('create policy read on public.%I for select to authenticated using (public.can_trip(trip_id))', t);
    execute format('create policy write on public.%I for all to authenticated using (public.can_trip(trip_id)) with check (public.can_trip(trip_id))', t);
  end loop;
  foreach t in array array['place_favorites','activity_notes','trip_reviews'] loop
    execute format('create policy write on public.%I for all to authenticated using (user_id = auth.uid() and public.can_trip(trip_id)) with check (user_id = auth.uid() and public.can_trip(trip_id))', t);
  end loop;
end $$;
create policy read on public.place_favorites for select to authenticated using (public.can_trip(trip_id));
create policy read on public.trip_reviews for select to authenticated using (public.can_trip(trip_id));

create policy read on public.expenses for select to authenticated using (public.can_trip(trip_id) and (not is_personal or created_by = auth.uid()));
create policy add on public.expenses for insert to authenticated with check (public.can_trip(trip_id) and created_by = auth.uid());
create policy edit on public.expenses for update to authenticated using (public.can_trip(trip_id) and (created_by = auth.uid() or (not is_personal and public.is_trip_admin(trip_id)))) with check (public.can_trip(trip_id) and (not is_personal or created_by = auth.uid()));
create policy del on public.expenses for delete to authenticated using (public.can_trip(trip_id) and (created_by = auth.uid() or (not is_personal and public.is_trip_admin(trip_id))));
create policy read on public.expense_shares for select to authenticated using (public.expense_visible(expense_id));
create policy write on public.expense_shares for all to authenticated using (public.expense_editable(expense_id)) with check (public.expense_editable(expense_id));

create policy read on public.settlements for select to authenticated using (public.can_trip(trip_id));
create policy add on public.settlements for insert to authenticated with check (public.can_trip(trip_id) and created_by = auth.uid() and status = 'pending');
create policy del on public.settlements for delete to authenticated using (public.can_trip(trip_id) and ((created_by = auth.uid() and status <> 'confirmed') or public.is_trip_admin(trip_id)));
revoke insert, update on public.settlements from authenticated;
grant insert (id, trip_id, from_traveler, to_traveler, amount, paid_on, note) on public.settlements to authenticated;

create policy read on public.polls for select to authenticated using (public.is_member(group_id));
create policy edit on public.polls for update to authenticated using (public.is_member(group_id) and (created_by = auth.uid() or public.is_group_admin(group_id))) with check (public.is_member(group_id));
create policy del on public.polls for delete to authenticated using (public.is_member(group_id) and (created_by = auth.uid() or public.is_group_admin(group_id)));
revoke insert, update on public.polls from authenticated;
grant update (closed, closes_at) on public.polls to authenticated;
create policy read on public.poll_options for select to authenticated using (public.is_member(group_id));
revoke insert, update, delete on public.poll_options from authenticated;
create policy read on public.poll_votes for select to authenticated using (user_id = auth.uid() or public.can_see_poll_voters(poll_id));
revoke insert, update, delete on public.poll_votes from authenticated;

create policy read on public.tasks for select to authenticated using (public.can_trip(trip_id) and (scope = 'shared' or created_by = auth.uid()));
create policy add on public.tasks for insert to authenticated with check (public.can_trip(trip_id) and created_by = auth.uid());
create policy edit on public.tasks for update to authenticated using (public.can_trip(trip_id) and (scope = 'shared' or created_by = auth.uid())) with check (public.can_trip(trip_id) and (scope = 'shared' or created_by = auth.uid()));
create policy del on public.tasks for delete to authenticated using (public.can_trip(trip_id) and (created_by = auth.uid() or (scope = 'shared' and public.is_trip_admin(trip_id))));

create policy read on public.documents for select to authenticated using ((owner_id = auth.uid() and public.is_member(group_id)) or public.can_read_document(id));
create policy add on public.documents for insert to authenticated with check (owner_id = auth.uid() and public.is_member(group_id) and path like group_id::text || '/' || id::text || '/%');
create policy edit on public.documents for update to authenticated using (owner_id = auth.uid() and public.is_member(group_id)) with check (owner_id = auth.uid());
create policy del on public.documents for delete to authenticated using (owner_id = auth.uid());
revoke update on public.documents from authenticated;
grant update (title, kind, visibility, allow_offline, expires_on, hotel_id, transport_id, expense_id, settlement_id) on public.documents to authenticated;
create policy read on public.document_shares for select to authenticated using (user_id = auth.uid() or public.owns_document(document_id));
create policy write on public.document_shares for all to authenticated using (public.owns_document(document_id)) with check (public.owns_document(document_id));

create policy read on public.memories for select to authenticated using (public.can_trip(trip_id));
create policy add on public.memories for insert to authenticated with check (public.can_trip(trip_id) and user_id = auth.uid() and path like trip_id::text || '/%');
create policy del on public.memories for delete to authenticated using (public.can_trip(trip_id) and (user_id = auth.uid() or public.is_trip_admin(trip_id)));
revoke update on public.memories from authenticated;

create policy read on public.ai_suggestions for select to authenticated using (user_id = auth.uid() and public.can_trip(trip_id));
create policy edit on public.ai_suggestions for update to authenticated using (user_id = auth.uid() and public.can_trip(trip_id)) with check (user_id = auth.uid());
revoke insert, update, delete on public.ai_suggestions from authenticated;   -- written by the server; kept so the daily limit holds
grant update (accepted) on public.ai_suggestions to authenticated;

create policy read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy edit on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy del on public.notifications for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy own on public.push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────── function privileges ─────────────
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('is_member','is_group_admin','can_trip','is_trip_admin','shares_group','expense_visible','expense_editable','owns_document','can_read_document','can_see_poll_voters',
      'can_read_storage_document','owns_storage_document','try_uuid','create_group','invite_preview','join_group','create_trip','save_expense','respond_settlement','create_poll','cast_vote') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.invite_preview(text) to anon;

-- ───────────── storage ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars','avatars',true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('covers','covers',true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('documents','documents',false, 20971520, array['application/pdf','image/jpeg','image/png','image/webp']),
  ('memories','memories',false, 104857600, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy tc_avatar_add on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy tc_avatar_read on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy tc_avatar_del on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy tc_cover_add on storage.objects for insert to authenticated with check (bucket_id = 'covers' and public.is_member(public.try_uuid((storage.foldername(name))[1])));
create policy tc_cover_read on storage.objects for select to authenticated using (bucket_id = 'covers' and public.is_member(public.try_uuid((storage.foldername(name))[1])));
create policy tc_doc_add on storage.objects for insert to authenticated with check (bucket_id = 'documents' and public.owns_storage_document(name));
create policy tc_doc_read on storage.objects for select to authenticated using (bucket_id = 'documents' and public.can_read_storage_document(name));
create policy tc_doc_del on storage.objects for delete to authenticated using (bucket_id = 'documents' and public.owns_storage_document(name));
create policy tc_mem_add on storage.objects for insert to authenticated with check (bucket_id = 'memories' and public.can_trip(public.try_uuid((storage.foldername(name))[1])));
create policy tc_mem_read on storage.objects for select to authenticated using (bucket_id = 'memories' and public.can_trip(public.try_uuid((storage.foldername(name))[1])));
create policy tc_mem_del on storage.objects for delete to authenticated using (bucket_id = 'memories' and (owner_id = auth.uid()::text or public.is_trip_admin(public.try_uuid((storage.foldername(name))[1]))));

-- ───────────── realtime ─────────────
do $$ declare t text; begin
  foreach t in array array['groups','group_members','parties','travelers','messages','availability','announcements','trips','trip_destinations','trip_participants','hotels','rooms','room_guests','transports','transport_passengers',
    'places','place_favorites','activities','activity_participants','trip_budgets','payments','expenses','expense_shares','settlements','polls','poll_options','tasks','documents','document_shares','memories','trip_reviews','notifications'] loop
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;
