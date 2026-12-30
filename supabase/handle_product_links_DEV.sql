-- DEV SQL candidate; not applied. Generate migration in approved local CLI before deploying.
begin;
create table public.handle_product_links (
  sku text primary key check (sku in (
      'K01-D20-GD',
      'K01-D25-GD',
      'K02-D30-GD',
      'K03-D30-GD',
      'K04-D30-GD',
      'H01-L55-GD',
      'H01-P64-GD',
      'H01-P76-GD',
      'H01-P96-GD',
      'H01-P128-GD',
      'H01-P160-GD',
      'H01-P192-GD',
      'H01-P224-GD',
      'H01-P256-GD',
      'H01-P288-GD',
      'H01-P320-GD',
      'H01-L600-GD',
      'H01-L800-GD',
      'H01-L1000-GD',
      'K01-D20-BK',
      'K01-D25-BK',
      'K02-D30-BK',
      'H01-L55-BK',
      'H01-P96-BK',
      'H01-P128-BK',
      'H01-P160-BK',
      'H01-P192-BK',
      'H01-P320-BK',
      'H01-L600-BK',
      'H01-L800-BK',
      'H01-L1000-BK',
      'H02-L50-GD',
      'H02-P96-GD',
      'H02-P128-GD',
      'H02-P160-GD',
      'H02-P192-GD',
      'H02-L600-GD',
      'H02-L800-GD',
      'H02-L1000-GD',
      'H02-L50-BK',
      'H02-P96-BK',
      'H02-P128-BK',
      'H02-P160-BK',
      'H02-P192-BK',
      'H02-L600-BK',
      'H02-L800-BK',
      'H02-L1000-BK'
  )),
  url text,
  enabled boolean not null default false,
  constraint handle_links_url_https check (
    url is null or (
      char_length(url) between 12 and 2048
      and url ~ '^https://([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}(:443)?([/?#].*)?$'
      and url !~ '[[:space:][:cntrl:]]' and octet_length(url)=char_length(url)
      and url !~* '^https://[^/?#]*\.(localhost|local|internal)(:443)?([/?#]|$)'
      and position(chr(92) in url)=0
      and position(chr(34) in url)=0 and position(chr(39) in url)=0
      and position(chr(60) in url)=0 and position(chr(62) in url)=0
    )
  ),
  constraint handle_links_enabled_has_url check (not enabled or url is not null)
);
alter table public.handle_product_links enable row level security;
revoke all on public.handle_product_links from public, anon, authenticated;
grant select on public.handle_product_links to anon, authenticated;
grant insert, update on public.handle_product_links to authenticated;
create policy handle_links_read_enabled on public.handle_product_links
  for select to anon, authenticated using (enabled and url is not null);
create policy handle_links_admin_read on public.handle_product_links
  for select to authenticated using ((select public.ap_is_admin()));
create policy handle_links_admin_insert on public.handle_product_links
  for insert to authenticated with check ((select public.ap_is_admin()));
create policy handle_links_admin_update on public.handle_product_links
  for update to authenticated using ((select public.ap_is_admin()))
  with check ((select public.ap_is_admin()));
commit;
