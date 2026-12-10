-- Driver 3-step flow: في الطريق للمحل → استلمت الأوردر → تم التوصيل
alter table public.ds_orders add column if not exists to_shop_at timestamptz;

create or replace function public.api_driver_to_shop(p_token text, p_order_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; n int;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.ds_orders set to_shop_at = coalesce(to_shop_at, now())
   where id=p_order_id and driver_id=v.id and status='on_way';
  get diagnostics n = row_count;
  return json_build_object('ok', n>0);
end $f$;

create or replace function public.api_driver_orders(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(o order by o.assigned_at desc nulls last), '[]'::json) into res from (
    select o.id, o.code, o.customer_name, o.customer_phone, o.address, o.notes,
           o.delivery_fee, o.total, o.status, o.assigned_at, o.to_shop_at, o.arrived_at, o.delivered_at,
           b.name as business_name, b.lat as business_lat, b.lon as business_lon,
           (select coalesce(json_agg(json_build_object('name',i.name,'qty',i.qty)),'[]'::json)
              from public.ds_order_items i where i.order_id=o.id) as items
    from public.ds_orders o
    left join public.businesses b on b.id=o.business_id
    where o.driver_id = v.id and o.status in ('on_way','done')
    limit 50
  ) o;
  return res;
end $f$;

create or replace function public.api_office_orders(p_token text, p_tab text default 'new')
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role not in ('office','admin') then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(o order by o.created_at desc), '[]'::json) into res from (
    select o.id, o.code, o.customer_name, o.customer_phone, o.address, o.notes,
           o.subtotal, o.delivery_fee, o.total, o.payment_method, o.status,
           o.created_at, o.accepted_at, o.assigned_at, o.to_shop_at, o.arrived_at, o.delivered_at,
           b.name as business_name,
           d.name as driver_name, d.phone as driver_phone,
           (select coalesce(json_agg(json_build_object('name',i.name,'qty',i.qty,'price',i.price)),'[]'::json)
              from public.ds_order_items i where i.order_id = o.id) as items
    from public.ds_orders o
    left join public.businesses b on b.id = o.business_id
    left join public.staff d      on d.id = o.driver_id
    where case p_tab
            when 'new'     then o.status = 'new'
            when 'active'  then o.status in ('accepted','on_way')
            when 'done'    then o.status = 'done'
            when 'rejected'then o.status = 'rejected'
            else true end
      and (v.role = 'admin' or v.business_id is null or true)
    limit 100
  ) o;
  return res;
end $f$;

create or replace function public.api_order_status(p_code text, p_phone text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare res json;
begin
  select json_build_object(
           'ok', true,
           'code', o.code,
           'status', o.status,
           'stage', case when o.status='done' then 'delivered'
                         when o.arrived_at is not null then 'picked'
                         when o.to_shop_at is not null then 'to_shop'
                         when o.driver_id is not null then 'assigned'
                         else o.status end,
           'subtotal', o.subtotal,
           'delivery_fee', o.delivery_fee,
           'total', coalesce(o.total, o.subtotal),
           'payment_method', o.payment_method,
           'business_name', b.name,
           'driver_name', s.name,
           'driver_phone', s.phone,
           'created_at', o.created_at,
           'accepted_at', o.accepted_at,
           'assigned_at', o.assigned_at,
           'to_shop_at', o.to_shop_at,
           'arrived_at', o.arrived_at,
           'delivered_at', o.delivered_at
         )
    into res
    from public.ds_orders o
    left join public.businesses b on b.id = o.business_id
    left join public.staff s on s.id = o.driver_id
   where upper(trim(o.code)) = upper(trim(p_code))
     and trim(o.customer_phone) = trim(p_phone)
   limit 1;
  if res is null then return json_build_object('ok',false,'message','مفيش أوردر بالكود والرقم دول'); end if;
  return res;
end $f$;

-- push: notify the assigned driver
create or replace function public.ds_orders_push() returns trigger
language plpgsql security definer set search_path to 'public' as $f$
declare body jsonb; hdrs jsonb;
begin
  hdrs := jsonb_build_object('Content-Type','application/json','Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k');
  begin
    if tg_op = 'INSERT' then
      body := jsonb_build_object('event','new_order','record',row_to_json(NEW));
    elsif tg_op = 'UPDATE' and NEW.driver_id is not null and NEW.driver_id is distinct from OLD.driver_id then
      body := jsonb_build_object('event','assigned','record',row_to_json(NEW));
    else
      return NEW;
    end if;
    perform net.http_post(
      url := 'https://gqpaeycopasvkyqziivt.supabase.co/functions/v1/push-new-order',
      body := body, headers := hdrs, timeout_milliseconds := 5000);
  exception when others then
    raise warning 'push hook failed: %', sqlerrm;
  end;
  return NEW;
end $f$;

drop trigger if exists ds_orders_push_tg on public.ds_orders;
create trigger ds_orders_push_tg after insert or update of driver_id on public.ds_orders
for each row execute function public.ds_orders_push();
