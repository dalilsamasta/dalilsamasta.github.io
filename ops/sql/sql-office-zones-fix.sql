-- إصلاح: عمود sort_order ناقص في نتيجة api_admin_office_zones
create or replace function public.api_admin_office_zones(p_token text, p_office_id uuid)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.sort_order, x.name),'[]'::json) into res from (
    select z.id as zone_id, z.name, z.fee as zone_fee, z.minutes as zone_minutes, z.is_active,
           z.sort_order,
           oz.fee as office_fee, oz.minutes as office_minutes,
           (oz.id is not null) as covered
      from public.delivery_zones z
      left join public.office_zones oz on oz.zone_id = z.id and oz.office_id = p_office_id
  ) x;
  return res;
end $fn$;
