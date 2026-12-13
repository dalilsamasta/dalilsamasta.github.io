-- تحديد موقع المحل على الخريطة (المحل بنفسه أو الأدمن)
create or replace function public.api_shop_location(p_token text, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff;
begin
  v := public.api_shop_ctx(p_token);
  if p_lat is null or p_lng is null or p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    raise exception 'اختار مكان على الخريطة الأول' using errcode='22023';
  end if;
  update public.businesses set lat = p_lat, lon = p_lng where id = v.business_id;
  return jsonb_build_object('ok', true, 'lat', p_lat, 'lng', p_lng);
end $function$;

create or replace function public.api_admin_set_location(
  p_token text, p_business_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if p_business_id is null then raise exception 'اختار المحل' using errcode='22023'; end if;
  if p_lat is null or p_lng is null or p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    raise exception 'اختار مكان على الخريطة الأول' using errcode='22023';
  end if;
  update public.businesses set lat = p_lat, lon = p_lng where id = p_business_id;
  return jsonb_build_object('ok', true, 'lat', p_lat, 'lng', p_lng);
end $function$;

grant execute on function public.api_shop_location(text,double precision,double precision) to anon, authenticated;
grant execute on function public.api_admin_set_location(text,uuid,double precision,double precision) to anon, authenticated;
create or replace function public.api_shop_location_get(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; b public.businesses;
begin
  v := public.api_shop_ctx(p_token);
  select * into b from public.businesses where id = v.business_id;
  return jsonb_build_object('lat', b.lat, 'lng', b.lon, 'address', b.address, 'name', b.name);
end $function$;
grant execute on function public.api_shop_location_get(text) to anon, authenticated;
