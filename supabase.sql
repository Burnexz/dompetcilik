-- Jalankan sekali di Supabase: SQL Editor > New query > Run
create table if not exists public.dompet_keluarga (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  versi      integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.dompet_keluarga enable row level security;

revoke all on public.dompet_keluarga from anon;
grant select, insert, update on public.dompet_keluarga to authenticated;

drop policy if exists "baca sendiri" on public.dompet_keluarga;
create policy "baca sendiri" on public.dompet_keluarga
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "tambah sendiri" on public.dompet_keluarga;
create policy "tambah sendiri" on public.dompet_keluarga
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "ubah sendiri" on public.dompet_keluarga;
create policy "ubah sendiri" on public.dompet_keluarga
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
