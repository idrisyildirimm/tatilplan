-- Free Supabase projects pause after a week without database activity. A scheduled GitHub workflow calls keepalive()
-- every few days. It writes one timestamp, at most once an hour, and touches nothing else.
create table public.keepalive (id int primary key default 1 check (id = 1), seen_at timestamptz not null default now());
alter table public.keepalive enable row level security; -- no policies: only the function below writes it
insert into public.keepalive default values;

create function public.keepalive() returns timestamptz
language sql volatile security definer set search_path = '' as $$
  update public.keepalive set seen_at = now() where id = 1 and seen_at < now() - interval '1 hour';
  select seen_at from public.keepalive where id = 1;
$$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
