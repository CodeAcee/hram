-- «Життя храму»: новини, події, оголошення. Читають усі, пише лише працівник храму
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 5000),
  photos text[] not null default '{}' check (
    cardinality(photos) <= 10
    and array_position(photos, null) is null
    and array_to_string(photos, ' ') ~ '^([0-9a-f-]{36}\.jpg( |$))*$'
  ),
  created_at timestamptz not null default now()
);
create index posts_created_at on public.posts (created_at desc);
alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated, service_role;
grant select, delete on public.posts to authenticated;
grant insert (title, body, photos) on public.posts to authenticated;
grant select on public.posts to anon;
create policy "everyone reads posts" on public.posts for select to anon, authenticated using (true);
create policy "staff adds posts" on public.posts for insert to authenticated
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff deletes posts" on public.posts for delete to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');

-- Фото до новин. Відкриті за посиланням, список файлів бачить лише працівник
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('life', 'life', true, 3145728, '{image/jpeg}');
create policy "staff lists life" on storage.objects for select to authenticated
  using (bucket_id = 'life' and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff uploads life" on storage.objects for insert to authenticated
  with check (bucket_id = 'life' and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff deletes life" on storage.objects for delete to authenticated
  using (bucket_id = 'life' and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');

-- Строк зберігання: прочитану записку видаляємо за добу (щоб встигли скасувати помилкову позначку),
-- сорокоуст після сорокового дня
create function public.purge_notes() returns void
language sql security invoker set search_path = '' as $$
  delete from public.notes n where case when n.treba = 's'
    then n.service_date + 40 < (now() at time zone 'Europe/Kyiv')::date
    else exists (select 1 from public.note_days d where d.note_id = n.id)
      and not exists (select 1 from public.note_days d where d.note_id = n.id and d.done_at > now() - interval '1 day') end;
$$;
revoke execute on function public.purge_notes from public, anon, authenticated, service_role;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('purge-notes', '15 1 * * *', 'select public.purge_notes()');
