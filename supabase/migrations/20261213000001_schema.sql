-- TripCrew: tables, constraints, helper functions
create extension if not exists pgcrypto with schema extensions;

-- ───────────── platform ─────────────
create table public.plans (
  id text primary key,
  name text not null,
  max_trips int,          -- null = unlimited
  max_members int,
  ai_daily_limit int not null default 20,
  is_active boolean not null default true
);
insert into public.plans (id, name, ai_daily_limit) values ('free','Ücretsiz',20), ('premium','Premium',100);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings values
  ('signups_enabled','true'), ('ai_enabled','true'), ('ai_model','"claude-opus-5-5"'),
  ('email_enabled','true'), ('push_enabled','true'), ('whatsapp_enabled','false'),
  ('maintenance_message','""');

-- Only the service role can touch this table (no policies, no grants).
create table public.app_secrets (key text primary key, value text not null, updated_at timestamptz not null default now());

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid, action text not null, target text, detail jsonb,
  created_at timestamptz not null default now()
);

-- ───────────── people ─────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_url text,
  phone text check (char_length(phone) <= 40),
  birth_date date,
  locale text not null default 'tr' check (locale in ('tr','en')),
  default_currency text not null default 'TRY' check (default_currency in ('TRY','EUR','USD','GBP')),
  preferences text not null default '' check (char_length(preferences) <= 1000),
  emergency_name text, emergency_phone text,
  notify_email boolean not null default true,
  notify_push boolean not null default true,
  notify_whatsapp boolean not null default false,
  is_platform_admin boolean not null default false,
  is_suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  cover_url text,
  plan_id text not null default 'free' references public.plans(id),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index on public.group_members(user_id);

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  code text not null unique default translate(encode(extensions.gen_random_bytes(12),'base64'),'+/=','xyz'),
  expires_at timestamptz not null default now() + interval '14 days',
  max_uses int check (max_uses > 0),
  uses int not null default 0,
  revoked boolean not null default false,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- couple / family units
create table public.parties (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null default 'couple' check (kind in ('couple','family')),
  created_at timestamptz not null default now(),
  unique (id, group_id)
);

-- everyone who travels; may or may not have an account (children, partners)
create table public.travelers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'adult' check (kind in ('adult','child')),
  party_id uuid,
  created_at timestamptz not null default now(),
  unique (group_id, user_id),
  unique (id, group_id),
  foreign key (party_id, group_id) references public.parties(id, group_id) on delete set null (party_id)
);
create index on public.travelers(group_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.messages(group_id, created_at desc);

create table public.availability (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day date not null,
  status text not null check (status in ('yes','maybe','no')),
  primary key (group_id, user_id, day)
);

-- ───────────── trips ─────────────
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  cover_url text, cover_credit text,
  start_date date not null, end_date date not null,
  timezone text not null default 'Europe/Istanbul',
  budget numeric(14,2) not null default 0 check (budget >= 0),
  currency text not null default 'TRY' check (currency in ('TRY','EUR','USD','GBP')),
  status text not null default 'planning' check (status in ('planning','confirmed','cancelled')),
  emergency_info text not null default '' check (char_length(emergency_info) <= 2000),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date), check (end_date - start_date <= 365)
);
create index on public.trips(group_id, start_date);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  trip_id uuid references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 4000),
  pinned boolean not null default false,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.announcements(group_id, created_at desc);

create table public.trip_destinations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  country_code text, country text not null, city text not null,
  lat double precision check (lat between -90 and 90), lng double precision check (lng between -180 and 180),
  arrive_on date, leave_on date,
  status text not null default 'chosen' check (status in ('chosen','candidate')),
  est_cost numeric(14,2) check (est_cost >= 0),   -- per person, user estimate, trip currency
  pros text not null default '', cons text not null default '',
  position int not null default 0,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.trip_destinations(trip_id);

create table public.trip_participants (
  trip_id uuid not null references public.trips(id) on delete cascade,
  traveler_id uuid not null references public.travelers(id) on delete cascade,
  primary key (trip_id, traveler_id)
);

create table public.hotels (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  address text not null default '', phone text,
  lat double precision check (lat between -90 and 90), lng double precision check (lng between -180 and 180),
  check_in date, check_out date,
  room_type text not null default '',
  total_price numeric(14,2) not null default 0 check (total_price >= 0),
  deposit numeric(14,2) not null default 0 check (deposit >= 0),
  currency text not null default 'TRY' check (currency in ('TRY','EUR','USD','GBP')),
  booking_url text check (booking_url is null or booking_url ~* '^https?://'),
  reservation_no text,
  cancellation_policy text not null default '', cancel_until date,
  image_urls text[] not null default '{}',
  notes text not null default '',
  status text not null default 'option' check (status in ('option','booked','rejected')),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  check (check_out is null or check_in is null or check_out > check_in),
  check (deposit <= total_price)
);
create index on public.hotels(trip_id);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null, hotel_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  room_type text not null default '', capacity int not null default 2 check (capacity between 1 and 20),
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  foreign key (hotel_id, trip_id) references public.hotels(id, trip_id) on delete cascade
);
create table public.room_guests (
  room_id uuid not null, trip_id uuid not null,
  traveler_id uuid not null references public.travelers(id) on delete cascade,
  primary key (room_id, traveler_id),
  foreign key (room_id, trip_id) references public.rooms(id, trip_id) on delete cascade
);

create table public.transports (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  kind text not null check (kind in ('flight','bus','train','ferry','car','rental','taxi','transfer')),
  company text not null default '', ref_no text, reservation_no text,
  from_place text not null, to_place text not null,
  from_lat double precision, from_lng double precision, to_lat double precision, to_lng double precision,
  depart_at timestamp, arrive_at timestamp,      -- local wall-clock time at each place
  price numeric(14,2) not null default 0 check (price >= 0),
  currency text not null default 'TRY' check (currency in ('TRY','EUR','USD','GBP')),
  baggage text not null default '',
  booking_url text check (booking_url is null or booking_url ~* '^https?://'),
  notes text not null default '',
  status text not null default 'planned' check (status in ('planned','booked','cancelled')),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, trip_id)
);
create index on public.transports(trip_id, depart_at);
create table public.transport_passengers (
  transport_id uuid not null, trip_id uuid not null,
  traveler_id uuid not null references public.travelers(id) on delete cascade,
  seat text, ticket_no text,
  primary key (transport_id, traveler_id),
  foreign key (transport_id, trip_id) references public.transports(id, trip_id) on delete cascade
);

-- ───────────── places & programme ─────────────
create table public.places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  source text not null default 'manual' check (source in ('manual','osm','google')),
  source_id text, source_url text,
  name text not null check (char_length(name) between 1 and 200),
  category text not null default 'other',
  address text not null default '',
  lat double precision check (lat between -90 and 90), lng double precision check (lng between -180 and 180),
  opening_hours text, price_range text,
  rating numeric(2,1) check (rating between 0 and 5), rating_count int,
  website text check (website is null or website ~* '^https?://'),
  booking_url text check (booking_url is null or booking_url ~* '^https?://'),
  phone text, photo_url text, photo_credit text,
  notes text not null default '',
  visited boolean not null default false,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, trip_id), unique (trip_id, source, source_id)
);
create index on public.places(trip_id);
create table public.place_favorites (
  place_id uuid not null, trip_id uuid not null,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  primary key (place_id, user_id),
  foreign key (place_id, trip_id) references public.places(id, trip_id) on delete cascade
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  day date not null, start_time time, end_time time,
  title text not null check (char_length(title) between 1 and 200),
  category text not null default 'other',
  place_id uuid, place_name text not null default '', address text not null default '',
  lat double precision check (lat between -90 and 90), lng double precision check (lng between -180 and 180),
  cost numeric(14,2) not null default 0 check (cost >= 0),          -- per person
  cost_is_estimate boolean not null default true,
  currency text not null default 'TRY' check (currency in ('TRY','EUR','USD','GBP')),
  reservation text not null default '',
  reservation_url text check (reservation_url is null or reservation_url ~* '^https?://'),
  travel_minutes int check (travel_minutes between 0 and 1440),
  notes text not null default '',
  position int not null default 0,
  source text not null default 'manual' check (source in ('manual','ai','place')),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  check (end_time is null or start_time is not null),
  foreign key (place_id, trip_id) references public.places(id, trip_id) on delete set null (place_id)
);
create index on public.activities(trip_id, day, start_time);
create table public.activity_participants (
  activity_id uuid not null, trip_id uuid not null,
  traveler_id uuid not null references public.travelers(id) on delete cascade,
  primary key (activity_id, traveler_id),
  foreign key (activity_id, trip_id) references public.activities(id, trip_id) on delete cascade
);
create table public.activity_notes (
  activity_id uuid not null, trip_id uuid not null,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  primary key (activity_id, user_id),
  foreign key (activity_id, trip_id) references public.activities(id, trip_id) on delete cascade
);

-- ───────────── finance (records only, never moves money) ─────────────
create table public.trip_budgets (
  trip_id uuid not null references public.trips(id) on delete cascade,
  category text not null, amount numeric(14,2) not null check (amount >= 0),
  primary key (trip_id, category)
);

-- something that must be paid to a hotel, airline, agency… (deposit, instalment, balance)
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  payee text not null default '',
  kind text not null default 'full' check (kind in ('full','deposit','installment','balance')),
  category text not null default 'other',
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'TRY' check (currency in ('TRY','EUR','USD','GBP')),
  due_on date,
  responsible_id uuid references public.travelers(id) on delete set null,
  hotel_id uuid, transport_id uuid,
  note text not null default '',
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  foreign key (hotel_id, trip_id) references public.hotels(id, trip_id) on delete set null (hotel_id),
  foreign key (transport_id, trip_id) references public.transports(id, trip_id) on delete set null (transport_id)
);
create index on public.payments(trip_id, due_on);

-- money that was actually spent. A (partial) payment of a `payments` row is an expense with payment_id.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  payment_id uuid,
  title text not null check (char_length(title) between 1 and 160),
  payee text not null default '',
  category text not null default 'other',
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency in ('TRY','EUR','USD','GBP')),
  rate numeric(18,8) not null default 1 check (rate > 0),     -- to the trip currency
  amount_base numeric(14,2) not null check (amount_base > 0),
  spent_on date not null default current_date,
  paid_by uuid references public.travelers(id) deferrable initially deferred,
  is_personal boolean not null default false,
  split_mode text not null default 'equal' check (split_mode in ('equal','party','custom')),
  note text not null default '',
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  check (not (is_personal and payment_id is not null)),
  check (is_personal or paid_by is not null),
  foreign key (payment_id, trip_id) references public.payments(id, trip_id) on delete set null (payment_id)
);
create index on public.expenses(trip_id, spent_on);
create index on public.expenses(payment_id);
create table public.expense_shares (
  expense_id uuid not null, trip_id uuid not null,
  traveler_id uuid not null references public.travelers(id) deferrable initially deferred,
  amount_base numeric(14,2) not null check (amount_base >= 0),
  primary key (expense_id, traveler_id),
  foreign key (expense_id, trip_id) references public.expenses(id, trip_id) on delete cascade
);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_traveler uuid not null references public.travelers(id) deferrable initially deferred,
  to_traveler uuid not null references public.travelers(id) deferrable initially deferred,
  amount numeric(14,2) not null check (amount > 0),     -- trip currency
  paid_on date not null default current_date,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  note text not null default '',
  responded_by uuid, responded_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  check (from_traveler <> to_traveler)
);
create index on public.settlements(trip_id);

-- ───────────── decisions, tasks, documents ─────────────
create table public.polls (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  trip_id uuid references public.trips(id) on delete cascade,
  kind text not null default 'custom' check (kind in ('destination','hotel','date','budget','restaurant','activity','custom')),
  question text not null check (char_length(question) between 1 and 300),
  anonymous boolean not null default false,
  multiple boolean not null default false,
  closes_at timestamptz,
  closed boolean not null default false,
  voter_count int not null default 0,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, group_id)
);
create index on public.polls(group_id, created_at desc);
create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null, group_id uuid not null,
  label text not null check (char_length(label) between 1 and 200),
  detail text not null default '', ref_id uuid,
  position int not null default 0, vote_count int not null default 0,
  unique (id, poll_id),
  foreign key (poll_id, group_id) references public.polls(id, group_id) on delete cascade
);
create index on public.poll_options(poll_id);
create table public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (option_id, user_id),
  foreign key (option_id, poll_id) references public.poll_options(id, poll_id) on delete cascade
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'other' check (kind in ('ticket','hotel','payment','passport','packing','car','transfer','restaurant','insurance','other')),
  scope text not null default 'shared' check (scope in ('shared','personal')),
  assignee uuid references public.profiles(id) on delete set null,
  due_on date, done boolean not null default false, done_at timestamptz, done_by uuid,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.tasks(trip_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  trip_id uuid references public.trips(id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'other' check (kind in ('ticket','hotel','invoice','receipt','visa','passport','insurance','other')),
  path text not null unique, mime text not null, size bigint not null check (size > 0),
  visibility text not null default 'private' check (visibility in ('private','selected','group')),
  allow_offline boolean not null default false,
  expires_on date,
  hotel_id uuid references public.hotels(id) on delete set null,
  transport_id uuid references public.transports(id) on delete set null,
  expense_id uuid references public.expenses(id) on delete set null,
  settlement_id uuid references public.settlements(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.documents(trip_id);
create table public.document_shares (
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (document_id, user_id)
);

-- ───────────── memories ─────────────
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  path text not null unique, kind text not null check (kind in ('image','video')),
  caption text not null default '' check (char_length(caption) <= 500), taken_on date,
  created_at timestamptz not null default now()
);
create index on public.memories(trip_id);
create table public.trip_reviews (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

-- ───────────── AI & notifications ─────────────
create table public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  prompt text not null, reply text not null default '',
  items jsonb not null default '[]',
  accepted int[] not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.ai_suggestions(trip_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  trip_id uuid references public.trips(id) on delete cascade,
  type text not null, data jsonb not null default '{}', link text,
  dedupe_key text, read_at timestamptz,
  dispatched_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index on public.notifications(user_id, created_at desc);
create index on public.notifications(created_at) where dispatched_at is null;
create table public.notification_deliveries (
  id bigint generated always as identity primary key,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  channel text not null check (channel in ('email','push','whatsapp')),
  status text not null check (status in ('sent','failed')), error text,
  created_at timestamptz not null default now()
);
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);
