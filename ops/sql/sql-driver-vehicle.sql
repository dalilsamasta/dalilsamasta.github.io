-- رقم العربية للمندوب (بيظهر في كارت السواق عند العميل)
create or replace function public.api_office_driver_vehicle(p_token text, p_driver_id uuid, p_vehicle_no text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; n int;
begin
  v := public.staff_auth(p_token);
  if v.role not in ('office','admin') then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.staff
     set vehicle_no = nullif(btrim(coalesce(p_vehicle_no,'')),'')
   where id = p_driver_id and role = 'driver'
     and (v.role = 'admin' or office_id = v.id);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'المندوب مش تابع للمكتب' using errcode='22023'; end if;
  return jsonb_build_object('ok', true, 'vehicle_no', (select vehicle_no from public.staff where id = p_driver_id));
end $function$;
grant execute on function public.api_office_driver_vehicle(text,uuid,text) to anon, authenticated;
