-- Записки. Публічний ключ (anon) не має жодних прав: подання йде через функцію submit-note
create table public.notes (
  id uuid primary key,
  treba text not null check (treba in ('z', 'a', 'u', 's', 'm', 'p')),
  kind text check (kind in ('z', 'u')),
  names text[] not null check (
    cardinality(names) between 1 and 30
    and array_position(names, null) is null
    and length(array_to_string(names, '')) <= 1800
  ),
  service_date date not null,
  amount integer not null default 0 check (amount between 0 and 100000),
  payment_status text not null default 'none' check (payment_status in ('none', 'pending', 'paid')),
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  check ((treba = 's') = (kind is not null)),
  check ((amount = 0) = (payment_status = 'none'))
);
create index notes_service_date on public.notes (service_date, id);

-- Виконання окремо: у сорокоуста 40 позначок, по одній на день
create table public.note_days (
  note_id uuid not null references public.notes on delete cascade,
  day date not null,
  done_at timestamptz not null default now(),
  primary key (note_id, day)
);

-- Для обмеження частоти: лише хеш адреси, живе не довше доби
create table public.submit_log (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index submit_log_at on public.submit_log (at);

alter table public.notes enable row level security;
alter table public.note_days enable row level security;
alter table public.submit_log enable row level security;

revoke all on public.notes, public.note_days, public.submit_log from anon, authenticated, service_role;
grant select, delete on public.notes to authenticated;
grant update (accepted, payment_status) on public.notes to authenticated;
grant select, insert, delete on public.note_days to authenticated;
grant select, insert on public.notes to service_role;
grant select, insert, delete on public.submit_log to service_role;

-- Самого входу мало: потрібна роль staff, яку ставить адміністратор (app_metadata користувач змінити не може)
create policy "staff reads notes" on public.notes for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff updates notes" on public.notes for update to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff deletes notes" on public.notes for delete to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff reads days" on public.note_days for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff marks days" on public.note_days for insert to authenticated
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff unmarks days" on public.note_days for delete to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');

-- Ліміт і запис в одній транзакції. Викликає лише функція submit-note
create function public.submit_note(
  p_id uuid, p_treba text, p_kind text, p_names text[], p_date date, p_amount integer, p_ip_hash text
) returns text
language plpgsql security invoker set search_path = '' as $$
begin
  -- ponytail: один замок на всі подання; для храму досить, інакше замок на ip_hash
  perform pg_advisory_xact_lock(4040);
  -- повтор після обриву зв'язку: записка вже є
  if exists (select 1 from public.notes where id = p_id) then return 'duplicate'; end if;

  delete from public.submit_log where at < now() - interval '1 day';
  -- мобільні оператори ділять одну адресу між багатьма людьми, тому ліміт не надто суворий
  if (select count(*) from public.submit_log where ip_hash = p_ip_hash and at > now() - interval '10 minutes') >= 10
    or (select count(*) from public.submit_log where at > now() - interval '1 hour') >= 300
  then return 'limited'; end if;

  insert into public.submit_log (ip_hash) values (p_ip_hash);
  insert into public.notes (id, treba, kind, names, service_date, amount, payment_status)
  values (p_id, p_treba, p_kind, p_names, p_date, p_amount, case when p_amount > 0 then 'pending' else 'none' end);
  return 'ok';
end $$;
revoke execute on function public.submit_note from public, anon, authenticated;
grant execute on function public.submit_note to service_role;
