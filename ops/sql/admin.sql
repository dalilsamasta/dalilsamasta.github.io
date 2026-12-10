
-- ===== لوحة تحكم الأبليكيشن: جداول + صلاحيات أدمن =====
create table if not exists public.app_banners(
  id bigserial primary key,
  title text,
  image_url text not null,
  link_type text default 'none',
  link_url text,
  business_id uuid,
  category_id bigint,
  sort_order integer default 0,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.app_banners enable row level security;
drop policy if exists app_banners_read on public.app_banners;
create policy app_banners_read on public.app_banners for select using (is_active);
grant select on public.app_banners to anon, authenticated;

create table if not exists public.notifications(
  id bigserial primary key,
  title text not null,
  body text not null,
  is_active boolean default true,
  created_by text,
  created_at timestamptz default now()
);
alter table public.notifications enable row level security;
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select using (is_active);
grant select on public.notifications to anon, authenticated;

create or replace function public.api_admin_stats(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; r json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select json_build_object(
    'shops_total', (select count(*) from public.businesses),
    'shops_active', (select count(*) from public.businesses where coalesce(status,'')='active'),
    'products', (select count(*) from public.business_products where coalesce(is_active,true)),
    'ratings', (select count(*) from public.business_ratings),
    'views', (select coalesce(sum(views_count),0) from public.businesses),
    'banners', (select count(*) from public.app_banners),
    'ads', (select count(*) from public.ads where coalesce(is_active,true)),
    'notifications', (select count(*) from public.notifications),
    'visits_7d', (select count(*) from public.site_visits where created_at > now() - interval '7 days'),
    'categories', (select count(*) from public.categories where coalesce(is_active,true)),
    'areas', (select count(*) from public.areas where coalesce(is_active,true))
  ) into r;
  return r;
end $f$;

create or replace function public.api_admin_banners(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.sort_order, x.id),'[]'::json) into res from (
    select b.id, b.title, b.image_url, b.link_type, b.link_url, b.business_id, b.category_id,
           b.sort_order, b.is_active, b.created_at, bi.name as business_name
      from public.app_banners b left join public.businesses bi on bi.id=b.business_id) x;
  return res;
end $f$;

create or replace function public.api_admin_banner_save(p_token text, p_id bigint default null, p_title text default null,
  p_image_url text default null, p_link_type text default 'none', p_link_url text default null,
  p_business_id uuid default null, p_category_id bigint default null, p_sort integer default 0, p_active boolean default true)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; nid bigint;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_image_url,'')),'')='' then raise exception 'البنر محتاج صورة' using errcode='22023'; end if;
  if p_id is null then
    insert into public.app_banners(title,image_url,link_type,link_url,business_id,category_id,sort_order,is_active)
    values (p_title,p_image_url,coalesce(p_link_type,'none'),p_link_url,p_business_id,p_category_id,coalesce(p_sort,0),coalesce(p_active,true))
    returning id into nid;
  else
    update public.app_banners set title=p_title, image_url=p_image_url, link_type=coalesce(p_link_type,'none'),
      link_url=p_link_url, business_id=p_business_id, category_id=p_category_id,
      sort_order=coalesce(p_sort,0), is_active=coalesce(p_active,true), updated_at=now()
     where id=p_id returning id into nid;
  end if;
  return json_build_object('ok',true,'id',nid);
end $f$;

create or replace function public.api_admin_banner_delete(p_token text, p_id bigint)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  delete from public.app_banners where id=p_id;
  return json_build_object('ok',true);
end $f$;

create or replace function public.api_admin_shops(p_token text, p_q text default null)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.created_at desc nulls last),'[]'::json) into res from (
    select b.id, b.name, b.description, b.phone, b.whatsapp, b.address, b.status, b.image_url,
           b.category_id, c.name as category_name, b.area_id, a.name as area_name,
           b.rating, b.views_count, b.has_delivery, b.lat, b.lon, b.created_at,
           (select count(*) from public.business_products p where p.business_id=b.id) as products
      from public.businesses b
      left join public.categories c on c.id=b.category_id
      left join public.areas a on a.id=b.area_id
     where coalesce(btrim(p_q),'')='' or b.name ilike '%'||btrim(p_q)||'%'
     limit 300) x;
  return res;
end $f$;

create or replace function public.api_admin_shop_save(p_token text, p_id uuid default null, p_name text default null,
  p_description text default null, p_phone text default null, p_whatsapp text default null, p_address text default null,
  p_category_id bigint default null, p_area_id bigint default null, p_image_url text default null,
  p_status text default 'active', p_has_delivery boolean default false, p_lat double precision default null, p_lon double precision default null)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; nid uuid;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_name,'')),'')='' then raise exception 'اسم المحل مطلوب' using errcode='22023'; end if;
  if p_id is null then
    insert into public.businesses(name,description,phone,whatsapp,address,category_id,area_id,image_url,status,has_delivery,lat,lon)
    values (btrim(p_name),p_description,p_phone,p_whatsapp,p_address,p_category_id,p_area_id,p_image_url,coalesce(p_status,'active'),coalesce(p_has_delivery,false),p_lat,p_lon)
    returning id into nid;
  else
    update public.businesses set name=btrim(p_name), description=p_description, phone=p_phone, whatsapp=p_whatsapp,
      address=p_address, category_id=p_category_id, area_id=p_area_id, image_url=coalesce(p_image_url,image_url),
      status=coalesce(p_status,status), has_delivery=coalesce(p_has_delivery,has_delivery),
      lat=coalesce(p_lat,lat), lon=coalesce(p_lon,lon)
     where id=p_id returning id into nid;
  end if;
  return json_build_object('ok',true,'id',nid);
end $f$;

create or replace function public.api_admin_shop_status(p_token text, p_id uuid, p_status text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.businesses set status=p_status where id=p_id;
  return json_build_object('ok',true);
end $f$;

create or replace function public.api_admin_products(p_token text, p_business_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.sort_order, x.created_at),'[]'::json) into res from (
    select id, name, description, price, image_url, is_active, sort_order, created_at
      from public.business_products where business_id=p_business_id) x;
  return res;
end $f$;

create or replace function public.api_admin_product_save(p_token text, p_id uuid default null, p_business_id uuid default null,
  p_name text default null, p_description text default null, p_price numeric default 0, p_image_url text default null,
  p_active boolean default true, p_sort integer default 0)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; nid uuid;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_name,'')),'')='' then raise exception 'اسم المنتج مطلوب' using errcode='22023'; end if;
  if p_id is null then
    if p_business_id is null then raise exception 'المحل مطلوب' using errcode='22023'; end if;
    insert into public.business_products(business_id,name,description,price,image_url,is_active,sort_order)
    values (p_business_id,btrim(p_name),p_description,coalesce(p_price,0),p_image_url,coalesce(p_active,true),coalesce(p_sort,0))
    returning id into nid;
  else
    update public.business_products set name=btrim(p_name), description=p_description, price=coalesce(p_price,price),
      image_url=coalesce(p_image_url,image_url), is_active=coalesce(p_active,is_active), sort_order=coalesce(p_sort,sort_order)
     where id=p_id returning id into nid;
  end if;
  return json_build_object('ok',true,'id',nid);
end $f$;

create or replace function public.api_admin_product_delete(p_token text, p_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  delete from public.business_products where id=p_id;
  return json_build_object('ok',true);
end $f$;

create or replace function public.api_admin_ads(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.sort_order, x.id desc),'[]'::json) into res from (
    select id,title,description,brand,image_url,link_url,style,sort_order,is_active,start_date,end_date,whatsapp,discount_percent
      from public.ads) x;
  return res;
end $f$;

create or replace function public.api_admin_ad_save(p_token text, p_id bigint default null, p_title text default null,
  p_description text default null, p_brand text default null, p_image_url text default null, p_link_url text default null,
  p_style text default null, p_sort integer default 0, p_active boolean default true, p_whatsapp text default null,
  p_discount smallint default null)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; nid bigint;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if p_id is null then
    insert into public.ads(title,description,brand,image_url,link_url,style,sort_order,is_active,whatsapp,discount_percent)
    values (p_title,p_description,p_brand,p_image_url,p_link_url,p_style,coalesce(p_sort,0),coalesce(p_active,true),p_whatsapp,p_discount)
    returning id into nid;
  else
    update public.ads set title=p_title, description=p_description, brand=p_brand,
      image_url=coalesce(p_image_url,image_url), link_url=p_link_url, style=p_style,
      sort_order=coalesce(p_sort,0), is_active=coalesce(p_active,true), whatsapp=p_whatsapp, discount_percent=p_discount
     where id=p_id returning id into nid;
  end if;
  return json_build_object('ok',true,'id',nid);
end $f$;

create or replace function public.api_admin_ad_delete(p_token text, p_id bigint)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  delete from public.ads where id=p_id;
  return json_build_object('ok',true);
end $f$;

create or replace function public.api_admin_taxonomy(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; r json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select json_build_object(
    'categories', (select coalesce(json_agg(json_build_object('id',id,'name',name,'parent_id',parent_id,'sort_order',sort_order,'is_active',is_active) order by sort_order, name),'[]'::json) from public.categories),
    'areas', (select coalesce(json_agg(json_build_object('id',id,'name',name,'center_id',center_id,'is_active',is_active) order by name),'[]'::json) from public.areas),
    'centers', (select coalesce(json_agg(json_build_object('id',id,'name',name,'governorate_id',governorate_id) order by name),'[]'::json) from public.centers),
    'governorates', (select coalesce(json_agg(json_build_object('id',id,'name',name) order by name),'[]'::json) from public.governorates)
  ) into r;
  return r;
end $f$;

create or replace function public.api_admin_notifications(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.created_at desc),'[]'::json) into res from (
    select id,title,body,is_active,created_by,created_at from public.notifications limit 100) x;
  return res;
end $f$;

create or replace function public.api_admin_notify_send(p_token text, p_title text, p_body text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; nid bigint;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_title,'')),'')='' or coalesce(btrim(coalesce(p_body,'')),'')='' then
    raise exception 'العنوان والنص مطلوبين' using errcode='22023';
  end if;
  insert into public.notifications(title,body,created_by) values (btrim(p_title),btrim(p_body),v.name) returning id into nid;
  return json_build_object('ok',true,'id',nid);
end $f$;

create or replace function public.api_admin_notification_toggle(p_token text, p_id bigint, p_active boolean)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.notifications set is_active=coalesce(p_active,true) where id=p_id;
  return json_build_object('ok',true);
end $f$;
