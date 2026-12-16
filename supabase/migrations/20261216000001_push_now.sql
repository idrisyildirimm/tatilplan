-- Deliver notifications the moment they are written instead of waiting for the next cron tick.
-- One HTTP call per insert statement (notify_group inserts a row per member in one statement).
-- Needs two Vault secrets on the server: cron_secret (same as CRON_SECRET) and site_url. Without them this does nothing.
create extension if not exists pg_net with schema extensions;

create or replace function public.kick_dispatch() returns trigger language plpgsql security definer set search_path = '' as $$
declare s text; u text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'cron_secret';
  select decrypted_secret into u from vault.decrypted_secrets where name = 'site_url';
  if s is null or u is null then return null; end if;
  perform net.http_get(url := rtrim(u, '/') || '/api/cron?send=1', headers := jsonb_build_object('Authorization', 'Bearer ' || s), timeout_milliseconds := 10000);
  return null;
exception when others then return null; -- a failed call must never block the insert; the cron tick still sends
end $$;
revoke all on function public.kick_dispatch() from public, anon, authenticated;

drop trigger if exists notifications_kick on public.notifications;
create trigger notifications_kick after insert on public.notifications for each statement execute function public.kick_dispatch();
