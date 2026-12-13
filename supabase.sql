-- The Analyst — tabella per la sincronizzazione su Supabase.
-- Va eseguita una volta nello STESSO progetto Supabase di The Ledger: SQL Editor → New query → incolla → Run.
-- Contiene i bilanci (dati pubblici), i tuoi giudizi e i parametri di valutazione. Solo tu puoi leggerla.

create table if not exists public.analyst_records (
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id        text not null,
  updated   bigint not null,
  deleted   boolean not null default false,
  data      jsonb,
  server_ts timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists analyst_records_user_ts on public.analyst_records (user_id, server_ts);

alter table public.analyst_records enable row level security;

drop policy if exists "an_select_own" on public.analyst_records;
drop policy if exists "an_insert_own" on public.analyst_records;
drop policy if exists "an_update_own" on public.analyst_records;
drop policy if exists "an_delete_own" on public.analyst_records;
create policy "an_select_own" on public.analyst_records for select to authenticated using (auth.uid() = user_id);
create policy "an_insert_own" on public.analyst_records for insert to authenticated with check (auth.uid() = user_id);
create policy "an_update_own" on public.analyst_records for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "an_delete_own" on public.analyst_records for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.analyst_records to authenticated;
revoke all on public.analyst_records from anon;

create or replace function public.analyst_records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_ts := now();
  return new;
end $$;

drop trigger if exists analyst_records_touch on public.analyst_records;
create trigger analyst_records_touch before insert or update on public.analyst_records
for each row execute function public.analyst_records_touch();
