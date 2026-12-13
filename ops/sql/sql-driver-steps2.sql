-- 1) استلام المطعم لوحده (من غير ما يسجل on_way_at)
create or replace function public.api_driver_picked_up(p_token text, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; n int; t timestamptz;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.ds_orders
     set picked_up_at = coalesce(picked_up_at, now())
   where id = p_order_id and driver_id = v.id and status = 'on_way';
  get diagnostics n = row_count;
  select picked_up_at into t from public.ds_orders where id = p_order_id;
  return jsonb_build_object('ok', n > 0, 'picked_up_at', t);
end $function$;

-- 2) طلع للعميل (لازم يكون استلم من المطعم الأول)
create or replace function public.api_driver_on_way(p_token text, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; o public.ds_orders; n int;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select * into o from public.ds_orders where id = p_order_id and driver_id = v.id;
  if o.id is null then raise exception 'الأوردر مش بتاعك' using errcode='42501'; end if;
  if o.status <> 'on_way' then raise exception 'الأوردر مش في مرحلة التوصيل' using errcode='22023'; end if;
  if o.picked_up_at is null then
    raise exception 'سجّل استلام الأكل من المطعم الأول' using errcode='22023';
  end if;
  update public.ds_orders
     set on_way_at = coalesce(on_way_at, now())
   where id = p_order_id;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0, 'on_way_at', (select on_way_at from public.ds_orders where id = p_order_id));
end $function$;

grant execute on function public.api_driver_picked_up(text,uuid) to anon, authenticated;
grant execute on function public.api_driver_on_way(text,uuid) to anon, authenticated;

-- 3) backfill لتأكيد الاستلام للأوردرات اللي اتسلمت بالكود بس (مش استثناء المكتب)
update public.ds_orders o
   set delivered_confirmed_at = o.delivered_at
  from public.order_delivery_codes c
 where c.order_id = o.id
   and o.status = 'done'
   and o.delivered_at is not null
   and o.delivered_confirmed_at is null
   and c.used_at is not null
   and coalesce(c.delivery_mode, 'otp') = 'otp';
