-- Новину можна приховати: з сайту зникає, у кабінеті лишається
alter table public.posts add column hidden boolean not null default false;
grant update (hidden) on public.posts to authenticated;
drop policy "everyone reads posts" on public.posts;
create policy "everyone reads visible posts" on public.posts for select to anon, authenticated using (not hidden);
create policy "staff reads all posts" on public.posts for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
create policy "staff hides posts" on public.posts for update to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');
