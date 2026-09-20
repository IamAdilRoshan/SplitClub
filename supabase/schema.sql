-- SplitClub PostgreSQL Migration Script (Supabase)

-- 1. User Profiles Table
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  display_name text,
  avatar_url text,
  upi_id text,
  monthly_cap numeric default 6000,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profiles enable row level security;

create policy "Profiles viewable by all authenticated users & guests"
  on public.profiles for select using (true);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

-- Trigger to create profile automatically on auth signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Restaurant Bills Table
create table if not exists public.bills (
  id uuid default gen_random_uuid() primary key,
  code text unique not null,
  restaurant text not null,
  upi text not null,
  host_id uuid references auth.users(id) on delete set null,
  host_name text,
  locked boolean default false,
  created_at timestamptz default now()
);

alter table public.bills enable row level security;

create policy "Bills viewable by anyone with code"
  on public.bills for select using (true);

create policy "Anyone can create a bill"
  on public.bills for insert with check (true);

create policy "Host or table guests can update bill status"
  on public.bills for update using (true);

-- 3. Bill Items Table
create table if not exists public.bill_items (
  id uuid default gen_random_uuid() primary key,
  bill_code text references public.bills(code) on delete cascade not null,
  name text not null,
  price numeric not null,
  portions integer default 1,
  whole_table boolean default false,
  created_at timestamptz default now()
);

alter table public.bill_items enable row level security;

create policy "Bill items viewable by anyone"
  on public.bill_items for select using (true);

create policy "Anyone can add bill items"
  on public.bill_items for insert with check (true);

-- 4. Portion Claims Table
create table if not exists public.claims (
  id uuid default gen_random_uuid() primary key,
  item_id uuid references public.bill_items(id) on delete cascade not null,
  slot_index integer not null,
  claimed_by_name text not null,
  claimed_by_id uuid references auth.users(id) on delete set null,
  updated_at timestamptz default now(),
  unique(item_id, slot_index)
);

alter table public.claims enable row level security;

create policy "Claims viewable by anyone"
  on public.claims for select using (true);

create policy "Anyone can insert, update, or release claims"
  on public.claims for all using (true);
