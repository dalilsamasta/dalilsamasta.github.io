-- مناطق التوصيل على الخريطة: عمود polygon جديد + RPCs (إضافة فقط)
alter table public.delivery_zones add column if not exists polygon jsonb;

create or replace function public.api_admin_zones_geo(p_token text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(z order by z.sort_order, z.name),'[]'::json) into res from (
    select id, name, fee, minutes, is_active, sort_order, polygon
      from public.delivery_zones) z;
  return res;
end $fn$;

create or replace function public.api_admin_zone_polygon(p_token text, p_id uuid, p_polygon jsonb)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.delivery_zones set polygon = p_polygon, updated_at = now() where id = p_id;
  return json_build_object('ok', true);
end $fn$;
