-- مكاتب التوصيل: المكتب = صف في staff بدور office (نفس حساب الدخول الموجود)
-- إضافات فقط: عمود office_id على staff + جدول office_zones لأسعار كل مكتب لكل منطقة
alter table public.staff add column if not exists office_id uuid;

create table if not exists public.office_zones (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null,
  zone_id uuid not null,
  fee numeric(10,2),
  minutes int,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (office_id, zone_id)
);

create or replace function public.api_admin_offices(p_token text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.created_at),'[]'::json) into res from (
    select s.id, s.name, s.phone, s.is_active, s.created_at, s.notes,
      (select count(*) from public.staff d where d.office_id = s.id and d.role='driver') as drivers,
      (select count(*) from public.staff d where d.office_id = s.id and d.role='driver' and d.is_active) as drivers_active,
      (select count(*) from public.office_zones oz where oz.office_id = s.id) as zones,
      (select count(*) from public.office_zones oz where oz.office_id = s.id and oz.fee is null) as zones_no_fee
    from public.staff s
    where s.role = 'office'
  ) x;
  return res;
end $fn$;

create or replace function public.api_admin_office_save(p_token text, p_id uuid, p_name text, p_phone text, p_is_active boolean, p_notes text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; nid uuid;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_name,'')),'') = '' then
    raise exception 'اكتب اسم المكتب' using errcode='22023';
  end if;
  if p_id is null then
    insert into public.staff(role, name, phone, is_active, notes)
    values ('office', btrim(p_name), nullif(btrim(coalesce(p_phone,'')),''), coalesce(p_is_active,true), p_notes)
    returning id into nid;
  else
    update public.staff set name = btrim(p_name),
           phone = nullif(btrim(coalesce(p_phone,'')),''),
           is_active = coalesce(p_is_active,true), notes = p_notes
     where id = p_id and role = 'office'
     returning id into nid;
    if nid is null then raise exception 'المكتب مش موجود' using errcode='P0002'; end if;
  end if;
  return json_build_object('ok', true, 'id', nid);
end $fn$;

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
           oz.fee as office_fee, oz.minutes as office_minutes,
           (oz.id is not null) as covered
      from public.delivery_zones z
      left join public.office_zones oz on oz.zone_id = z.id and oz.office_id = p_office_id
     order by z.sort_order, z.name
  ) x;
  return res;
end $fn$;

create or replace function public.api_admin_office_zones_save(p_token text, p_office_id uuid, p_rows jsonb)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; r jsonb;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) loop
    if coalesce((r->>'covered')::boolean, false) then
      insert into public.office_zones(office_id, zone_id, fee, minutes, is_active)
      values (p_office_id, (r->>'zone_id')::uuid, nullif(r->>'fee','')::numeric,
              nullif(r->>'minutes','')::int, true)
      on conflict (office_id, zone_id) do update
        set fee = excluded.fee, minutes = excluded.minutes, is_active = true;
    else
      delete from public.office_zones
       where office_id = p_office_id and zone_id = (r->>'zone_id')::uuid;
    end if;
  end loop;
  return json_build_object('ok', true);
end $fn$;

create or replace function public.api_admin_office_drivers(p_token text, p_office_id uuid)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(json_build_object('id',d.id,'name',d.name,'phone',d.phone,'is_active',d.is_active)
           order by d.name),'[]'::json) into res
    from public.staff d where d.role='driver' and d.office_id = p_office_id;
  return res;
end $fn$;

create or replace function public.api_admin_driver_office(p_token text, p_driver_id uuid, p_office_id uuid)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.staff set office_id = p_office_id where id = p_driver_id and role='driver';
  return json_build_object('ok', true);
end $fn$;
