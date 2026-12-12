-- كوبونات الخصم — جدول جديد + RPCs (إضافة فقط، مفيش أي تغيير على جداول موجودة)
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null default 'percent',          -- percent | amount
  value numeric(10,2) not null default 0,
  min_total numeric(10,2) default 0,
  max_discount numeric(10,2),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int,
  used_count int not null default 0,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  created_by text
);

create or replace function public.api_admin_coupons(p_token text, p_q text default null)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; q text; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  q := nullif(btrim(coalesce(p_q,'')),'');
  select coalesce(json_agg(c order by c.created_at desc),'[]'::json) into res from (
    select id, code, kind, value, min_total, max_discount, starts_at, ends_at,
           usage_limit, used_count, is_active, notes, created_at
      from public.coupons
     where q is null or code ilike '%'||q||'%' or coalesce(notes,'') ilike '%'||q||'%'
     limit 500) c;
  return res;
end $fn$;

create or replace function public.api_admin_coupon_save(
  p_token text, p_id uuid, p_code text, p_kind text, p_value numeric,
  p_min_total numeric, p_max_discount numeric, p_starts date, p_ends date,
  p_usage_limit int, p_active boolean, p_notes text
) returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; newid uuid; cd text;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  cd := upper(regexp_replace(coalesce(nullif(btrim(p_code),''),'SMSTA-'||substr(md5(random()::text),1,4)), '\s+','','g'));
  if p_id is null then
    insert into public.coupons(code, kind, value, min_total, max_discount, starts_at, ends_at,
                               usage_limit, is_active, notes, created_by)
    values (cd, coalesce(p_kind,'percent'), coalesce(p_value,0), coalesce(p_min_total,0), p_max_discount,
            p_starts::timestamptz, (p_ends + 1)::timestamptz, p_usage_limit, coalesce(p_active,true), p_notes, v.name)
    returning id into newid;
  else
    update public.coupons set code=cd, kind=coalesce(p_kind,'percent'), value=coalesce(p_value,0),
           min_total=coalesce(p_min_total,0), max_discount=p_max_discount,
           starts_at=p_starts::timestamptz, ends_at=(p_ends + 1)::timestamptz,
           usage_limit=p_usage_limit, is_active=coalesce(p_active,true), notes=p_notes
     where id = p_id
     returning id into newid;
  end if;
  return json_build_object('ok', true, 'id', newid, 'code', cd);
end $fn$;

create or replace function public.api_admin_coupon_delete(p_token text, p_id uuid)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.coupons set is_active = false where id = p_id;
  return json_build_object('ok', true);
end $fn$;
