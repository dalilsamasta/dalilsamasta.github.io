create or replace function public.api_driver_stages(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'picked_up_at', o.picked_up_at, 'on_way_at', o.on_way_at,
      'lat', o.lat, 'lng', o.lng, 'status', o.status))
      from public.ds_orders o
     where o.driver_id = v.id and o.status = 'on_way'), '[]'::jsonb);
end $function$;
grant execute on function public.api_driver_stages(text) to anon, authenticated;
