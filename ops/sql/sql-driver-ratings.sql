-- ============================================================
-- driver ratings + 6-step timeline timestamps + vehicle number
-- no deletes anywhere, archive only
-- ============================================================

-- 1) رقم العربية في كارت السواق
alter table public.staff add column if not exists vehicle_no text;
comment on column public.staff.vehicle_no is 'رقم لوحة العربية اللي بيظهر في كارت السواق عند العميل';

-- 2) أعمدة الحالة الستة خطوات
alter table public.ds_orders add column if not exists picked_up_at timestamptz;
alter table public.ds_orders add column if not exists on_way_at timestamptz;
alter table public.ds_orders add column if not exists delivered_confirmed_at timestamptz;
comment on column public.ds_orders.picked_up_at is 'وقت ما السواق استلم الأكل من المطعم';
comment on column public.ds_orders.on_way_at is 'وقت ما السواق بقى في الطريق للعميل';
comment on column public.ds_orders.delivered_confirmed_at is 'وقت تأكيد العميل استلام الأوردر (كود التسليم)';

-- 3) جدول تقييم السواق
create table if not exists public.driver_ratings (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.ds_orders(id),
  driver_id          uuid not null references public.staff(id),
  office_id          uuid null references public.staff(id),
  business_id        uuid null references public.businesses(id),
  stars              smallint not null check (stars between 1 and 5),
  respectful         boolean not null default false,
  fast               boolean not null default false,
  polite             boolean not null default false,
  on_time            boolean not null default false,
  comment            text null,
  customer_device_id text null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz null,
  reply              text null,
  reply_at           timestamptz null,
  archived_at        timestamptz null,
  constraint driver_ratings_one_per_order unique (order_id)
);
create index if not exists driver_ratings_driver_idx on public.driver_ratings (driver_id, created_at desc);
create index if not exists driver_ratings_office_idx on public.driver_ratings (office_id, created_at desc);
create index if not exists driver_ratings_business_idx on public.driver_ratings (business_id, created_at desc);
alter table public.driver_ratings enable row level security;
comment on table public.driver_ratings is 'تقييم العميل للسواق بعد التسليم — تقييم واحد لكل أوردر، أرشفة بس';

-- 4) إحصاء مندوب واحد
create or replace function public.driver_rating_stats(p_driver uuid)
returns jsonb language sql stable as $function$
  select jsonb_build_object(
    'count', count(*),
    'avg', round(coalesce(avg(stars),0)::numeric, 2),
    's5', count(*) filter (where stars = 5),
    's4', count(*) filter (where stars = 4),
    's3', count(*) filter (where stars = 3),
    's2', count(*) filter (where stars = 2),
    's1', count(*) filter (where stars = 1),
    'respectful', count(*) filter (where respectful),
    'fast', count(*) filter (where fast),
    'polite', count(*) filter (where polite),
    'on_time', count(*) filter (where on_time)
  )
  from public.driver_ratings
  where driver_id = p_driver and archived_at is null;
$function$;

-- 5) العميل يقيّم السواق
create or replace function public.api_driver_rate(
  p_code text, p_phone text, p_stars integer,
  p_respectful boolean default false, p_fast boolean default false,
  p_polite boolean default false, p_on_time boolean default false,
  p_comment text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare o public.ds_orders; ph text; v_office uuid; r public.driver_ratings;
begin
  ph := regexp_replace(coalesce(p_phone,''),'\D','','g');
  select * into o from public.ds_orders where upper(code) = upper(btrim(coalesce(p_code,''))) limit 1;
  if o.id is null then raise exception 'الأوردر مش موجود' using errcode='22023'; end if;
  if regexp_replace(coalesce(o.customer_phone,''),'\D','','g') <> ph then
    raise exception 'رقم الموبايل مش مطابق' using errcode='42501';
  end if;
  if o.status <> 'done' then raise exception 'التقييم بيتفتح بعد التسليم بس' using errcode='22023'; end if;
  if o.delivered_confirmed_at is null then raise exception 'استلام الأوردر لسه ماتأكدش' using errcode='22023'; end if;
  if o.driver_id is null then raise exception 'الأوردر ده ملوش مندوب' using errcode='22023'; end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then
    raise exception 'التقييم من 1 لـ 5 نجوم' using errcode='22023';
  end if;
  if o.delivered_confirmed_at < now() - interval '7 days' then
    raise exception 'مدة التقييم خلصت (7 أيام من التسليم)' using errcode='22023';
  end if;
  if exists (select 1 from public.driver_ratings where order_id = o.id) then
    raise exception 'الأوردر ده اتقيّم قبل كده' using errcode='23505';
  end if;

  select office_id into v_office from public.staff where id = o.driver_id;

  insert into public.driver_ratings(order_id, driver_id, office_id, business_id, stars,
      respectful, fast, polite, on_time, comment, customer_device_id)
  values (o.id, o.driver_id, v_office, o.business_id, p_stars,
      coalesce(p_respectful,false), coalesce(p_fast,false), coalesce(p_polite,false), coalesce(p_on_time,false),
      nullif(btrim(coalesce(p_comment,'')), ''), p_device)
  returning * into r;

  return jsonb_build_object(
    'ok', true,
    'stars', r.stars,
    'created_at', r.created_at,
    'tags', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select 'محترم'::text as x where r.respectful
        union all select 'سريع' where r.fast
        union all select 'لبق' where r.polite
        union all select 'الوقت مناسب' where r.on_time) q)
  );
end $function$;

-- 6) العميل يشوف تقييمه لو موجود
create or replace function public.api_driver_rating_get(p_code text, p_phone text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare o public.ds_orders; ph text; r public.driver_ratings;
begin
  ph := regexp_replace(coalesce(p_phone,''),'\D','','g');
  select * into o from public.ds_orders where upper(code) = upper(btrim(coalesce(p_code,''))) limit 1;
  if o.id is null then raise exception 'الأوردر مش موجود' using errcode='22023'; end if;
  if regexp_replace(coalesce(o.customer_phone,''),'\D','','g') <> ph then
    raise exception 'رقم الموبايل مش مطابق' using errcode='42501';
  end if;
  select * into r from public.driver_ratings where order_id = o.id;
  return jsonb_build_object(
    'rated', r.id is not null,
    'can_rate', (o.status = 'done' and o.delivered_confirmed_at is not null and o.driver_id is not null
                 and r.id is null and o.delivered_confirmed_at >= now() - interval '7 days'),
    'stars', r.stars,
    'comment', r.comment,
    'created_at', r.created_at,
    'tags', case when r.id is null then '[]'::jsonb else (
        select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select 'محترم'::text as x where r.respectful
          union all select 'سريع' where r.fast
          union all select 'لبق' where r.polite
          union all select 'الوقت مناسب' where r.on_time) q) end
  );
end $function$;

-- 7) لوحة المندوب: إحصاءه + آخر التقييمات
create or replace function public.api_driver_ratings(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  return jsonb_build_object(
    'stats', public.driver_rating_stats(v.id),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
          'order_code', o.code, 'stars', r.stars, 'comment', r.comment, 'created_at', r.created_at,
          'reply', r.reply,
          'tags', (select coalesce(jsonb_agg(x),'[]'::jsonb) from (
              select 'محترم'::text as x where r.respectful
              union all select 'سريع' where r.fast
              union all select 'لبق' where r.polite
              union all select 'الوقت مناسب' where r.on_time) q)))
        from (select * from public.driver_ratings
               where driver_id = v.id and archived_at is null
               order by created_at desc limit 20) r
        join public.ds_orders o on o.id = r.order_id), '[]'::jsonb)
  );
end $function$;

-- 8) لوحة المكتب: تقييمات كل مندوبين المكتب
create or replace function public.api_office_driver_ratings(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; o uuid;
begin
  v := public.staff_auth(p_token);
  if v.role not in ('office','admin') then raise exception 'مش مسموح' using errcode='42501'; end if;
  o := case when v.role = 'office' then v.id else null end;
  return jsonb_build_object(
    'drivers', coalesce((
      select jsonb_agg(jsonb_build_object(
          'driver_id', d.id, 'name', d.name, 'phone', d.phone, 'vehicle_no', d.vehicle_no,
          'stats', public.driver_rating_stats(d.id)) order by d.name)
        from public.staff d
       where d.role = 'driver' and d.is_active is not false
         and (o is null or d.office_id = o)), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
          'order_code', oo.code, 'driver', d.name, 'stars', r.stars, 'comment', r.comment,
          'created_at', r.created_at, 'reply', r.reply, 'reply_at', r.reply_at,
          'tags', (select coalesce(jsonb_agg(x),'[]'::jsonb) from (
              select 'محترم'::text as x where r.respectful
              union all select 'سريع' where r.fast
              union all select 'لبق' where r.polite
              union all select 'الوقت مناسب' where r.on_time) q)))
        from (select * from public.driver_ratings
               where archived_at is null and (o is null or office_id = o)
               order by created_at desc limit 30) r
        join public.ds_orders oo on oo.id = r.order_id
        join public.staff d on d.id = r.driver_id), '[]'::jsonb)
  );
end $function$;

-- 9) رد المكتب على تقييم
create or replace function public.api_office_rating_reply(p_token text, p_id uuid, p_reply text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; n int;
begin
  v := public.staff_auth(p_token);
  if v.role not in ('office','admin') then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.driver_ratings r set reply = nullif(btrim(coalesce(p_reply,'')),''), reply_at = now(), updated_at = now()
   where r.id = p_id
     and (v.role = 'admin' or r.office_id = v.id or r.driver_id in (select id from public.staff where office_id = v.id));
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $function$;

-- 10) السواق استلم الأكل من المطعم
create or replace function public.api_driver_picked_up(p_token text, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v public.staff; n int; t timestamptz;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'driver' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.ds_orders
     set picked_up_at = coalesce(picked_up_at, now()),
         on_way_at    = coalesce(on_way_at, now())
   where id = p_order_id and driver_id = v.id and status = 'on_way';
  get diagnostics n = row_count;
  select picked_up_at into t from public.ds_orders where id = p_order_id;
  return jsonb_build_object('ok', n > 0, 'picked_up_at', t);
end $function$;

-- 11) تحديث دالة التسليم عشان تسجل تأكيد العميل
CREATE OR REPLACE FUNCTION public.api_driver_deliver(p_token text, p_order_id uuid, p_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.staff; o public.ds_orders; c public.order_delivery_codes; ok boolean; left_ int;
begin
  v := public.api_driver_ctx(p_token);
  select * into o from public.ds_orders where id=p_order_id and driver_id=v.id;
  if o.id is null then raise exception 'الأوردر مش بتاعك' using errcode='42501'; end if;
  if o.status='done' then raise exception 'الأوردر متسلم بالفعل' using errcode='22023'; end if;
  select * into c from public.order_delivery_codes where order_id=p_order_id;
  if c.id is null or c.revoked_at is not null then
    raise exception 'مفيش كود تسليم للأوردر ده، كلم المكتب' using errcode='22023';
  end if;
  if c.used_at is not null then raise exception 'الكود اتستخدم قبل كده' using errcode='22023'; end if;
  if c.locked then
    raise exception 'الكود مقفول بعد محاولات غلط. المكتب لازم يوافق' using errcode='22023';
  end if;
  if c.exception_status='approved' then
    update public.ds_orders set status='done', delivered_at=coalesce(delivered_at,now()),
        delivered_confirmed_at=coalesce(delivered_confirmed_at,now()) where id=p_order_id;
    update public.order_delivery_codes set used_at=now(), delivery_mode='exception' where id=c.id;
    perform public.otp_log(p_order_id,c.id,v,'delivered_exception',null);
    return json_build_object('ok',true,'mode','exception');
  end if;

  ok := (c.code_hash = public.otp_hash(btrim(coalesce(p_code,'')), p_order_id));
  if ok then
    update public.ds_orders set status='done', delivered_at=coalesce(delivered_at,now()),
        delivered_confirmed_at=coalesce(delivered_confirmed_at,now()) where id=p_order_id;
    update public.order_delivery_codes set used_at=now(), delivery_mode='otp' where id=c.id;
    perform public.otp_log(p_order_id,c.id,v,'attempt_ok','code accepted');
    return json_build_object('ok',true,'mode','otp');
  end if;

  update public.order_delivery_codes set attempts=attempts+1,
      locked = case when attempts+1 >= max_attempts then true else locked end
   where id=c.id returning attempts into left_;
  perform public.otp_log(p_order_id,c.id,v,'attempt_fail','wrong code');
  if left_ >= c.max_attempts then
    perform public.otp_log(p_order_id,c.id,v,'locked','max attempts reached');
    insert into public.notifications(title,body,created_by,kind,target,staff_id)
    values ('كود تسليم غلط 3 مرات','الأوردر '||o.code||' اتقفل — المندوب '||v.name||' محتاج تدخّل المكتب',
            v.name,'office','office',v.office_id);
    return json_build_object('ok',false,'locked',true,'attempts_left',0,
      'error','الكود غلط 3 مرات — الأوردر اتحوّل للمكتب');
  end if;
  return json_build_object('ok',false,'locked',false,'attempts_left',c.max_attempts-left_,
    'error','الكود غلط، فاضل '||(c.max_attempts-left_)||' محاولة');
end $function$

-- 12) صلاحيات التنفيذ
grant execute on function public.driver_rating_stats(uuid) to anon, authenticated;
grant execute on function public.api_driver_rate(text,text,integer,boolean,boolean,boolean,boolean,text,text) to anon, authenticated;
grant execute on function public.api_driver_rating_get(text,text) to anon, authenticated;
grant execute on function public.api_driver_ratings(text) to anon, authenticated;
grant execute on function public.api_office_driver_ratings(text) to anon, authenticated;
grant execute on function public.api_office_rating_reply(text,uuid,text) to anon, authenticated;
grant execute on function public.api_driver_picked_up(text,uuid) to anon, authenticated;
grant execute on function public.api_driver_deliver(text,uuid,text) to anon, authenticated;
