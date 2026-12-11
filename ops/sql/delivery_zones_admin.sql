-- ===== مناطق التوصيل وأسعارها (شاشة لوحة التحكم + لوحة المحل) =====
-- شغّل الملف ده في سوبابيز (SQL Editor) قبل ما تستعمل شاشة «التوصيل».
-- كل الأوامر آمنة لو اتشغلت أكتر من مرة (if not exists).

-- 1) جدول المناطق: السعر العام لكل منطقة
create table if not exists public.delivery_zones(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  fee numeric(10,2),
  minutes integer,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.delivery_zones add column if not exists name text;
alter table public.delivery_zones add column if not exists fee numeric(10,2);
alter table public.delivery_zones add column if not exists minutes integer;
alter table public.delivery_zones add column if not exists is_active boolean default true;
alter table public.delivery_zones add column if not exists sort_order integer default 0;
alter table public.delivery_zones add column if not exists created_at timestamptz default now();
alter table public.delivery_zones add column if not exists updated_at timestamptz default now();
alter table public.delivery_zones alter column is_active set default true;
alter table public.delivery_zones alter column sort_order set default 0;

-- 2) تغطية المحل + السعر الخاص
--    صف في business_zones معناه: المحل ده ليه إعداد خاص للمنطقة دي
--    (سعر مختلف، أو اختيارها لو المحل بيوصل مناطق محددة بس).
create table if not exists public.business_zones(
  business_id uuid not null references public.businesses(id) on delete cascade,
  zone_id uuid not null references public.delivery_zones(id) on delete cascade,
  fee_override numeric(10,2),
  created_at timestamptz default now(),
  primary key (business_id, zone_id)
);
alter table public.business_zones add column if not exists fee_override numeric(10,2);
alter table public.business_zones add column if not exists created_at timestamptz default now();

-- 3) نطاق التوصيل بتاع المحل: all = كل المناطق النشطة، selected = المناطق المختارة بس
alter table public.businesses add column if not exists delivery_scope text;
alter table public.businesses alter column delivery_scope set default 'all';
update public.businesses set delivery_scope = 'all' where coalesce(btrim(delivery_scope),'') = '';

-- 4) الصلاحيات: التطبيق يقرا المناطق النشطة بس، والباقي بيمر على الدوال
alter table public.delivery_zones enable row level security;
drop policy if exists delivery_zones_read on public.delivery_zones;
create policy delivery_zones_read on public.delivery_zones for select using (is_active);
grant select on public.delivery_zones to anon, authenticated;

alter table public.business_zones enable row level security;

-- ===== دوال لوحة التحكم =====
create or replace function public.api_admin_zones(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.sort_order, x.name),'[]'::json) into res from (
    select z.id, z.name, z.fee, z.minutes, z.is_active, z.sort_order,
      (select count(*) from public.businesses b
        where coalesce(b.has_delivery,false)
          and (coalesce(b.delivery_scope,'all')='all'
               or exists (select 1 from public.business_zones bz
                           where bz.business_id=b.id and bz.zone_id=z.id))) as shops,
      (select count(*) from public.business_zones bz
        where bz.zone_id=z.id and bz.fee_override is not null) as overrides
      from public.delivery_zones z) x;
  return res;
end $f$;

create or replace function public.api_admin_zone_save(p_token text, p_id uuid default null,
  p_name text default null, p_fee numeric default null, p_minutes integer default null,
  p_is_active boolean default true, p_sort_order integer default 0)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; nid uuid;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_name,'')),'')='' then
    raise exception 'اكتب اسم المنطقة' using errcode='22023';
  end if;
  if p_fee is not null and p_fee < 0 then
    raise exception 'سعر التوصيل ما ينفعش يكون بالسالب' using errcode='22023';
  end if;
  if p_minutes is not null and p_minutes < 0 then
    raise exception 'الوقت ما ينفعش يكون بالسالب' using errcode='22023';
  end if;
  if p_id is null then
    insert into public.delivery_zones(name,fee,minutes,is_active,sort_order)
    values (btrim(p_name),p_fee,p_minutes,coalesce(p_is_active,true),coalesce(p_sort_order,0))
    returning id into nid;
  else
    update public.delivery_zones
       set name=btrim(p_name), fee=p_fee, minutes=p_minutes,
           is_active=coalesce(p_is_active,is_active), sort_order=coalesce(p_sort_order,sort_order),
           updated_at=now()
     where id=p_id returning id into nid;
    if nid is null then raise exception 'المنطقة مش موجودة' using errcode='P0002'; end if;
  end if;
  return json_build_object('ok',true,'id',nid);
end $f$;

create or replace function public.api_admin_zone_delete(p_token text, p_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; used int;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select count(*) into used from public.business_zones where zone_id=p_id;
  delete from public.delivery_zones where id=p_id;
  return json_build_object('ok',true,'shops_cleared',used);
end $f$;

-- ===== دوال لوحة المحل =====
create or replace function public.api_shop_zones_get(p_token text, p_business_id uuid default null)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; bid uuid; res json;
begin
  v := public.staff_auth(p_token);
  bid := coalesce(p_business_id, v.business_id);
  if bid is null then raise exception 'الحساب ده مش مربوط بمحل' using errcode='42501'; end if;
  if v.role = 'shop' and v.business_id is distinct from bid then
    raise exception 'مش مسموح' using errcode='42501';
  end if;
  select json_build_object(
    'business_id', b.id,
    'name', b.name,
    'has_delivery', coalesce(b.has_delivery,false),
    'scope', coalesce(b.delivery_scope,'all'),
    'zones', coalesce((
      select json_agg(json_build_object(
               'id', z.id, 'name', z.name, 'fee', z.fee, 'minutes', z.minutes,
               'selected', (bz.zone_id is not null),
               'fee_override', bz.fee_override) order by z.sort_order, z.name)
        from public.delivery_zones z
        left join public.business_zones bz on bz.zone_id=z.id and bz.business_id=b.id
       where coalesce(z.is_active,true)), '[]'::json)
  ) into res
  from public.businesses b where b.id=bid;
  return coalesce(res,'{}'::json);
end $f$;

create or replace function public.api_shop_zones_save(p_token text, p_has_delivery boolean default null,
  p_scope text default null, p_zone_ids uuid[] default null, p_overrides jsonb default null,
  p_business_id uuid default null)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; bid uuid; k text; val text; zid uuid; sc text;
begin
  v := public.staff_auth(p_token);
  bid := coalesce(p_business_id, v.business_id);
  if bid is null then raise exception 'الحساب ده مش مربوط بمحل' using errcode='42501'; end if;
  if v.role = 'shop' and v.business_id is distinct from bid then
    raise exception 'مش مسموح' using errcode='42501';
  end if;
  sc := nullif(btrim(coalesce(p_scope,'')),'');
  if sc is not null and sc not in ('all','selected') then
    raise exception 'نطاق التوصيل غلط' using errcode='22023';
  end if;

  update public.businesses
     set has_delivery = coalesce(p_has_delivery, has_delivery),
         delivery_scope = coalesce(sc, delivery_scope, 'all')
   where id = bid;

  -- المحل بيوصل مناطق محددة: نشيل أي منطقة مش مختارة
  if coalesce(sc,'')='selected' then
    if p_zone_ids is null or array_length(p_zone_ids,1) is null then
      delete from public.business_zones where business_id=bid;
    else
      delete from public.business_zones
       where business_id=bid and not (zone_id = any(p_zone_ids));
      insert into public.business_zones(business_id, zone_id)
      select bid, unnest(p_zone_ids)
      on conflict (business_id, zone_id) do nothing;
    end if;
  end if;

  -- الأسعار الخاصة: قيمة = سعر خاص، فاضي = ياخد سعر المنطقة العام
  if p_overrides is not null then
    for k, val in select key, value from jsonb_each_text(p_overrides) loop
      zid := nullif(btrim(k),'')::uuid;
      if zid is null then continue; end if;
      if val is null or btrim(val)='' or btrim(val)='null' then
        update public.business_zones set fee_override=null
         where business_id=bid and zone_id=zid;
      else
        if btrim(val)::numeric < 0 then
          raise exception 'سعر التوصيل ما ينفعش يكون بالسالب' using errcode='22023';
        end if;
        insert into public.business_zones(business_id, zone_id, fee_override)
        values (bid, zid, btrim(val)::numeric)
        on conflict (business_id, zone_id) do update set fee_override=excluded.fee_override;
      end if;
    end loop;
  end if;

  -- «كل المناطق»: الصفوف بتبقى للأسعار الخاصة بس
  if coalesce(sc,'all')='all' then
    delete from public.business_zones where business_id=bid and fee_override is null;
  end if;

  return json_build_object('ok',true,'business_id',bid);
end $f$;

grant execute on function public.api_admin_zones(text) to anon, authenticated;
grant execute on function public.api_admin_zone_save(text,uuid,text,numeric,integer,boolean,integer) to anon, authenticated;
grant execute on function public.api_admin_zone_delete(text,uuid) to anon, authenticated;
grant execute on function public.api_shop_zones_get(text,uuid) to anon, authenticated;
grant execute on function public.api_shop_zones_save(text,boolean,text,uuid[],jsonb,uuid) to anon, authenticated;
