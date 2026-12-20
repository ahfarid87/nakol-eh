create table if not exists public.family_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 profile jsonb not null check (jsonb_typeof(profile) = 'object'),
 updated_at timestamptz not null default now()
);
alter table public.family_profiles enable row level security;
revoke all on public.family_profiles from anon;
grant select, insert, update on public.family_profiles to authenticated;
create policy "read own profile" on public.family_profiles for select to authenticated using (auth.uid() = user_id);
create policy "insert own profile" on public.family_profiles for insert to authenticated with check (auth.uid() = user_id);
create policy "update own profile" on public.family_profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
