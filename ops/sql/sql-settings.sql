-- الإعدادات + سجل العمليات + الأدوار والصلاحيات + سجل الأمان (إضافة فقط)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.app_settings(key, value) values ('general', '{}'::jsonb) on conflict (key) do nothing;

create table if not exists public.admin_audit (
  id bigserial primary key,
  staff_id uuid,
  staff_name text,
  action text not null,
  entity text,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.api_admin_settings_get(p_token text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_object_agg(key, value),'{}'::json) into res from public.app_settings;
  return res;
end $fn$;

create or replace function public.api_admin_settings_save(p_token text, p_key text, p_value jsonb)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  insert into public.app_settings(key, value, updated_at, updated_by)
  values (p_key, coalesce(p_value,'{}'::jsonb), now(), v.name)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = v.name;
  insert into public.admin_audit(staff_id, staff_name, action, entity, entity_id, detail)
  values (v.id, v.name, 'save_settings', 'app_settings', p_key, p_value);
  return json_build_object('ok', true);
end $fn$;

create or replace function public.api_admin_audit(p_token text, p_limit int default 100)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(a order by a.created_at desc),'[]'::json) into res from (
    select id, staff_name, action, entity, entity_id, detail, created_at
      from public.admin_audit
     order by created_at desc
     limit greatest(1, least(coalesce(p_limit,100),500))) a;
  return res;
end $fn$;

create or replace function public.api_admin_security_log(p_token text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.window_start desc),'[]'::json) into res from (
    select key, attempts, window_start, locked_until
      from public.auth_attempts
     order by window_start desc
     limit 200) x;
  return res;
end $fn$;

create or replace function public.api_admin_staff_list(p_token text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.role, x.name),'[]'::json) into res from (
    select s.id, s.name, s.phone, s.role, s.is_active, s.created_at,
           o.name as office_name, b.name as business_name
      from public.staff s
      left join public.staff o on o.id = s.office_id
      left join public.businesses b on b.id = s.business_id) x;
  return res;
end $fn$;

create or replace function public.api_admin_staff_save(
  p_token text, p_id uuid, p_name text, p_phone text, p_role text, p_is_active boolean)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; nid uuid;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_name,'')),'') = '' then
    raise exception 'اكتب الاسم' using errcode='22023';
  end if;
  if p_role not in ('admin','office','driver','shop') then
    raise exception 'الدور مش معروف' using errcode='22023';
  end if;
  if p_id is null then
    insert into public.staff(role, name, phone, is_active, must_set_password)
    values (p_role, btrim(p_name), nullif(btrim(coalesce(p_phone,'')),''), coalesce(p_is_active,true), true)
    returning id into nid;
  else
    update public.staff set name = btrim(p_name),
           phone = nullif(btrim(coalesce(p_phone,'')),''),
           role = p_role, is_active = coalesce(p_is_active,true)
     where id = p_id
     returning id into nid;
  end if;
  insert into public.admin_audit(staff_id, staff_name, action, entity, entity_id, detail)
  values (v.id, v.name, 'save_staff', 'staff', nid::text, jsonb_build_object('role', p_role, 'active', p_is_active));
  return json_build_object('ok', true, 'id', nid);
end $fn$;
