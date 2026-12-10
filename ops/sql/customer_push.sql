-- ============================================================
-- إشعارات العميل على تغيّر حالة الأوردر (ds_orders → notifications + push-fcm)
-- ============================================================

-- ١) جهاز العميل على الأوردر
alter table public.ds_orders add column if not exists customer_device_id text;
create index if not exists ds_orders_customer_device_idx on public.ds_orders(customer_device_id);

-- ٢) أعمدة سجل الإشعارات
alter table public.notifications add column if not exists device_id text;
alter table public.notifications add column if not exists order_id uuid references public.ds_orders(id) on delete set null;
alter table public.notifications add column if not exists order_code text;
alter table public.notifications add column if not exists kind text not null default 'broadcast';
alter table public.notifications add column if not exists push_sent boolean not null default false;
alter table public.notifications add column if not exists push_error text;
create index if not exists notifications_device_idx on public.notifications(device_id, created_at desc);
create index if not exists notifications_order_idx on public.notifications(order_id);
create index if not exists notifications_kind_idx on public.notifications(kind, created_at desc);

-- ٣) api_order_create: باراميتر جهاز اختياري (الطلبات القديمة من shop.html زي ما هي)
drop function if exists public.api_order_create(uuid,text,text,text,text,jsonb,numeric);
create or replace function public.api_order_create(
  p_business_id uuid, p_customer_name text, p_customer_phone text, p_address text,
  p_notes text default null, p_items jsonb default '[]'::jsonb,
  p_delivery_fee numeric default null, p_device_id text default null)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid; v_code text; v_sub numeric(10,2) := 0; v_dev text;
  it jsonb; pid uuid; q int; pr record;
begin
  if coalesce(btrim(p_customer_name),'')='' or coalesce(btrim(p_customer_phone),'')=''
     or coalesce(btrim(p_address),'')='' then
    raise exception 'بيانات الأوردر ناقصة: الاسم والتليفون والعنوان مطلوبين' using errcode='22023';
  end if;

  if p_business_id is null or not exists (select 1 from public.businesses b where b.id = p_business_id) then
    raise exception 'المحل ده مش متاح دلوقتي' using errcode='22023';
  end if;

  if coalesce(jsonb_array_length(coalesce(p_items,'[]'::jsonb)),0) = 0 then
    raise exception 'السلة فاضية' using errcode='22023';
  end if;

  v_dev := nullif(btrim(coalesce(p_device_id,'')),'');
  if v_dev is not null and length(v_dev) > 200 then v_dev := null; end if;

  for it in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
    pid := nullif(btrim(coalesce(it->>'product_id','')),'')::uuid;
    q   := coalesce((it->>'qty')::int, 1);
    if pid is null then
      raise exception 'فيه صنف في السلة مش معروف. حدّث الصفحة وجرب تاني' using errcode='22023';
    end if;
    if q < 1 or q > 99 then
      raise exception 'الكمية لازم تكون من 1 لـ 99' using errcode='22023';
    end if;

    select p.id, p.name, p.price, p.is_active into pr
      from public.business_products p
     where p.id = pid and p.business_id = p_business_id;

    if pr.id is null then
      raise exception 'الصنف ده مش تابع للمحل' using errcode='22023';
    end if;
    if pr.is_active is not true then
      raise exception 'الصنف "%" مش متاح للبيع دلوقتي', pr.name using errcode='22023';
    end if;
    if coalesce(pr.price,0) <= 0 then
      raise exception 'سعر الصنف "%" مش مظبوط. كلم المحل', pr.name using errcode='22023';
    end if;

    v_sub := v_sub + (pr.price * q);
  end loop;

  insert into public.ds_orders(business_id,customer_name,customer_phone,address,notes,
                               subtotal,delivery_fee,total,payment_method,status,customer_device_id)
  values (p_business_id, btrim(p_customer_name), btrim(p_customer_phone), btrim(p_address), p_notes,
          v_sub, p_delivery_fee, v_sub + coalesce(p_delivery_fee,0), 'cash', 'new', v_dev)
  returning id, code into v_id, v_code;

  for it in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
    pid := nullif(btrim(coalesce(it->>'product_id','')),'')::uuid;
    q   := coalesce((it->>'qty')::int, 1);
    select p.name, p.price into pr from public.business_products p
     where p.id = pid and p.business_id = p_business_id;
    insert into public.ds_order_items(order_id,product_id,name,price,qty)
    values (v_id, pid, pr.name, pr.price, q);
  end loop;

  return json_build_object('ok',true,'id',v_id,'code',v_code,'total', v_sub + coalesce(p_delivery_fee,0));
end $function$;

-- ٤) تريجر إشعار العميل على تغيّر الحالة
create or replace function public.ds_orders_customer_push()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  hdrs jsonb; v_title text; v_body text; v_kind text; v_nid bigint; v_dev text;
begin
  if tg_op <> 'UPDATE' then return NEW; end if;

  if NEW.status is distinct from OLD.status then
    if NEW.status = 'accepted' then
      v_title := 'تم قبول طلبك'; v_body := 'طلبك رقم ' || coalesce(NEW.code,'') || ' اتقبل وهنبدأ نجهزه.';
    elsif NEW.status = 'on_way' then
      v_title := 'السواق في الطريق للمحل'; v_body := 'طلبك رقم ' || coalesce(NEW.code,'') || ' اتكلف بيه سواق وهيجيبه.';
    elsif NEW.status = 'done' then
      v_title := 'طلبك وصل'; v_body := 'طلبك رقم ' || coalesce(NEW.code,'') || ' اتسلّم. شكرًا ليك.';
    elsif NEW.status = 'rejected' then
      v_title := 'مش قادرين ننفذ طلبك'; v_body := 'طلبك رقم ' || coalesce(NEW.code,'') || ' اترفض. كلم المكتب لو محتاج توضيح.';
    else
      return NEW;
    end if;
  elsif NEW.arrived_at is not null and NEW.arrived_at is distinct from OLD.arrived_at then
    v_title := 'السواق استلم طلبك'; v_body := 'طلبك رقم ' || coalesce(NEW.code,'') || ' مع السواق وفي الطريق ليك.';
  elsif NEW.to_shop_at is not null and NEW.to_shop_at is distinct from OLD.to_shop_at then
    v_title := 'السواق في الطريق للمحل'; v_body := 'طلبك رقم ' || coalesce(NEW.code,'') || ' السواق راح يستلمه من المحل.';
  else
    return NEW;
  end if;

  v_dev := nullif(btrim(coalesce(NEW.customer_device_id,'')),'');

  begin
    insert into public.notifications(title,body,is_active,created_by,device_id,order_id,order_code,kind,push_sent,push_error)
    values (v_title, v_body, true, 'order:' || coalesce(NEW.status,''), v_dev, NEW.id, NEW.code, 'order_status',
            (v_dev is not null), case when v_dev is null then 'no_device' else null end)
    returning id into v_nid;
  exception when others then
    raise warning 'customer notif log failed: %', sqlerrm;
    return NEW;
  end;

  if v_dev is null then return NEW; end if;

  begin
    hdrs := jsonb_build_object('Content-Type','application/json',
      'Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k');
    perform net.http_post(
      url := 'https://gqpaeycopasvkyqziivt.supabase.co/functions/v1/push-fcm',
      body := jsonb_build_object('title', v_title, 'body', v_body, 'device_id', v_dev,
                                 'data', jsonb_build_object('order_id', NEW.id::text, 'code', coalesce(NEW.code,''), 'type','order_status')),
      headers := hdrs, timeout_milliseconds := 5000);
  exception when others then
    update public.notifications set push_sent=false, push_error=sqlerrm where id = v_nid;
    raise warning 'customer push failed: %', sqlerrm;
  end;

  return NEW;
end $function$;

drop trigger if exists ds_orders_customer_push_tg on public.ds_orders;
create trigger ds_orders_customer_push_tg
after update of status, to_shop_at, arrived_at on public.ds_orders
for each row execute function public.ds_orders_customer_push();

-- ٥) سجل إشعارات الأدمن: الجماعي بس
create or replace function public.api_admin_notifications(p_token text)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.created_at desc),'[]'::json) into res from (
    select id,title,body,is_active,created_by,created_at from public.notifications
     where coalesce(kind,'broadcast') = 'broadcast' limit 100) x;
  return res;
end $function$;

-- ٦) سجل إشعارات العميل: العام + بتاع جهازه
create or replace function public.api_customer_notifications(p_device_id text)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_dev text; res json;
begin
  v_dev := nullif(btrim(coalesce(p_device_id,'')),'');
  select coalesce(json_agg(x order by x.created_at desc),'[]'::json) into res from (
    select id,title,body,kind,order_id,order_code,created_at from public.notifications
     where coalesce(is_active,true)
       and (device_id is null or (v_dev is not null and device_id = v_dev))
     order by created_at desc limit 50) x;
  return res;
end $function$;

grant execute on function public.api_customer_notifications(text) to anon, authenticated;
grant execute on function public.api_order_create(uuid,text,text,text,text,jsonb,numeric,text) to anon, authenticated;
