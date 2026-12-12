-- حالة «قيد التنفيذ» بين مقبول وفي الطريق (إضافة عمود nullable + RPC تغيير الحالة مع تسجيل في سجل العمليات)
alter table public.ds_orders add column if not exists in_progress_at timestamptz;

create or replace function public.api_admin_order_status(p_token text, p_id uuid, p_status text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; old text;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if p_status not in ('new','accepted','in_progress','on_way','done','rejected') then
    raise exception 'حالة غير معروفة' using errcode='22023';
  end if;
  select status into old from public.ds_orders where id = p_id;
  if old is null then raise exception 'الطلب مش موجود' using errcode='P0002'; end if;

  update public.ds_orders
     set status = p_status,
         in_progress_at = case when p_status = 'in_progress' then coalesce(in_progress_at, now()) else in_progress_at end,
         accepted_at    = case when p_status = 'accepted'    then coalesce(accepted_at, now()) else accepted_at end,
         delivered_at   = case when p_status = 'done'        then coalesce(delivered_at, now()) else delivered_at end,
         rejected_at    = case when p_status = 'rejected'    then coalesce(rejected_at, now()) else rejected_at end
   where id = p_id;

  insert into public.admin_audit(staff_id, staff_name, action, entity, entity_id, detail)
  values (v.id, v.name, 'order_status', 'ds_orders', p_id::text,
          jsonb_build_object('from', old, 'to', p_status));
  return json_build_object('ok', true, 'from', old, 'to', p_status);
end $fn$;
