-- ============================================================
-- إحداثيات العميل + موقع المندوب الحالي + دوال الخريطة
-- ============================================================

-- 1) إحداثيات العميل على الأوردر
alter table public.ds_orders add column if not exists lat double precision;
alter table public.ds_orders add column if not exists lng double precision;
comment on column public.ds_orders.lat is 'خط عرض موقع تسليم العميل';
comment on column public.ds_orders.lng is 'خط طول موقع تسليم العميل';

-- 2) آخر موقع معروف لكل مندوب
create table if not exists public.driver_locations (
  driver_id   uuid primary key references public.staff(id),
  lat         double precision not null,
  lng         double precision not null,
  accuracy_m  numeric null,
  order_id    uuid null references public.ds_orders(id),
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
alter table public.driver_locations enable row level security;
create index if not exists driver_locations_updated_idx on public.driver_locations (updated_at desc);
comment on table public.driver_locations is 'آخر موقع GPS لكل مندوب — بيتحدث من تطبيق المندوب';

-- 3) المندوب يبعت موقعه
create or replace function public.api_driver_location(
  p_token text, p_lat double precision, p_lng double precision,
  p_order_id uuid default null, p_accuracy numeric default null)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; t timestamptz;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if p_lat is null or p_lng is null or p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    raise exception 'إحداثيات غلط' using errcode='22023';
  end if;
  insert into public.driver_locations(driver_id, lat, lng, accuracy_m, order_id, updated_at)
  values (v.id, p_lat, p_lng, p_accuracy, p_order_id, now())
  on conflict (driver_id) do update
     set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m,
         order_id = coalesce(excluded.order_id, public.driver_locations.order_id),
         updated_at = now();
  select updated_at into t from public.driver_locations where driver_id = v.id;
  return jsonb_build_object('ok', true, 'updated_at', t);
end $function$;

-- 4) العميل يقرأ موقع السواق بتاع أوردره
create or replace function public.api_order_driver_location(p_code text, p_phone text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare o public.ds_orders; ph text; d public.staff; dl public.driver_locations; b public.businesses; phase text;
begin
  ph := regexp_replace(coalesce(p_phone,''),'\D','','g');
  select * into o from public.ds_orders where upper(code) = upper(btrim(coalesce(p_code,''))) limit 1;
  if o.id is null then raise exception 'الأوردر مش موجود' using errcode='22023'; end if;
  if regexp_replace(coalesce(o.customer_phone,''),'\D','','g') <> ph then
    raise exception 'رقم الموبايل مش مطابق' using errcode='42501';
  end if;

  phase := case
    when o.status = 'done' then 'delivered'
    when o.picked_up_at is not null then 'to_customer'
    when o.driver_id is not null then 'to_shop'
    else 'none' end;

  select * into b from public.businesses where id = o.business_id;
  if o.driver_id is not null then
    select * into d from public.staff where id = o.driver_id;
    select * into dl from public.driver_locations where driver_id = o.driver_id;
  end if;

  return jsonb_build_object(
    'phase', phase,
    'order', jsonb_build_object(
      'code', o.code, 'status', o.status,
      'lat', o.lat, 'lng', o.lng,
      'picked_up_at', o.picked_up_at, 'on_way_at', o.on_way_at, 'delivered_at', o.delivered_at),
    'shop', jsonb_build_object(
      'name', b.name, 'lat', b.lat, 'lng', b.lon, 'address', b.address, 'phone', b.phone),
    'driver', case when d.id is null then null else jsonb_build_object(
      'name', d.name, 'phone', d.phone, 'vehicle_no', d.vehicle_no,
      'lat', dl.lat, 'lng', dl.lng,
      'updated_at', dl.updated_at,
      'age_seconds', case when dl.updated_at is null then null
                          else extract(epoch from (now() - dl.updated_at))::int end) end
  );
end $function$;

grant execute on function public.api_driver_location(text,double precision,double precision,uuid,numeric) to anon, authenticated;
grant execute on function public.api_order_driver_location(text,text) to anon, authenticated;
