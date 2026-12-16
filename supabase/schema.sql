-- LeadHunter: выполнить целиком в Supabase -> SQL Editor -> New query -> Run
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text,
  source_type text not null default 'Другое',
  address text,
  phone text,
  website text,
  telegram text,
  vk text,
  whatsapp text,
  other_contact text,
  score text not null default 'Средняя' check (score in ('Высокая','Средняя','Низкая')),
  status text not null default 'Новый' check (status in ('Новый','Связались','Ответил','Заинтересован','Отказ','Клиент')),
  reason text,
  followup date,
  source_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_user_id_idx on public.leads(user_id);
create index if not exists leads_user_updated_idx on public.leads(user_id, updated_at desc);
alter table public.leads enable row level security;
drop policy if exists "Users can read own leads" on public.leads;
drop policy if exists "Users can insert own leads" on public.leads;
drop policy if exists "Users can update own leads" on public.leads;
drop policy if exists "Users can delete own leads" on public.leads;
create policy "Users can read own leads" on public.leads for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own leads" on public.leads for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own leads" on public.leads for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete own leads" on public.leads for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.leads to authenticated;

-- Keep updated_at accurate on every edit. Safe to re-run.
create or replace function public.leadhunter_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists leads_set_updated_at on public.leads;
create trigger leads_set_updated_at before update on public.leads
for each row execute function public.leadhunter_set_updated_at();

-- Restrict table access to signed-in users; row ownership is enforced by RLS above.
revoke all on public.leads from anon;
grant select, insert, update, delete on public.leads to authenticated;
