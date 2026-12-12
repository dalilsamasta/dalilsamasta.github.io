-- أقسام الجداول: قراءة عامة + أرشفة ناعمة (إضافة أعمدة archived_at فقط، مفيش مسح)
alter table public.leads              add column if not exists archived_at timestamptz;
alter table public.site_visits        add column if not exists archived_at timestamptz;
alter table public.search_logs        add column if not exists archived_at timestamptz;
alter table public.business_ratings   add column if not exists archived_at timestamptz;
alter table public.service_submissions add column if not exists archived_at timestamptz;
alter table public.emergency_numbers  add column if not exists archived_at timestamptz;

create or replace function public.api_admin_table(
  p_token text, p_entity text, p_q text default null, p_limit int default 50, p_offset int default 0)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; q text; src text; cols text; ord text; whr text; res json; tot bigint;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  q := nullif(btrim(coalesce(p_q,'')),'');

  select c.src, c.cols, c.ord into src, cols, ord from (values
    ('businesses','select id::text as id, name, phone, status, created_at from public.businesses','name,phone,status','created_at desc'),
    ('products','select p.id::text as id, p.name, b.name as business, p.price, p.is_active, p.created_at from public.business_products p left join public.businesses b on b.id=p.business_id','p.name,b.name','created_at desc'),
    ('categories','select id::text as id, name, is_active, sort_order from public.categories','name','sort_order'),
    ('groups','select id::text as id, name, sort_order from public.category_groups','name','sort_order'),
    ('areas','select id::text as id, name, area_type, is_active from public.areas','name,area_type','name'),
    ('profiles','select id::text as id, coalesce(nullif(name,''),display_name) as name, phone, area, is_verified, suspended, created_at from public.profiles','name,phone,area','created_at desc'),
    ('ratings','select r.id::text as id, b.name as business, r.stars, r.created_at from public.business_ratings r left join public.businesses b on b.id=r.business_id','b.name','created_at desc'),
    ('offers','select o.id::text as id, o.title, b.name as business, o.status, o.discount_percent, o.created_at from public.shop_offers o left join public.businesses b on b.id=o.business_id','o.title,b.name','created_at desc'),
    ('ads','select id::text as id, title, brand, is_active, sort_order, created_at from public.ads','title,brand','created_at desc'),
    ('notifications','select id::text as id, title, kind, created_at from public.notifications','title,kind','created_at desc'),
    ('leads','select id::text as id, name, phone, business_name, lead_type, created_at from public.leads','name,phone,business_name','created_at desc'),
    ('visits','select id::text as id, path, created_at from public.site_visits','path','created_at desc'),
    ('emergency','select id::text as id, name, number, sort_order from public.emergency_numbers','name,number','sort_order'),
    ('submissions','select id::text as id, business_name, phone, status, created_at from public.service_submissions','business_name,phone','created_at desc'),
    ('payments','select order_code as id, payment_method, payment_status, created_at from public.order_payments','order_code,payment_method','created_at desc'),
    ('devices','select device_id as id, platform, is_active, created_at from public.fcm_tokens','device_id,platform','created_at desc'),
    ('searches','select term as id, results_count, created_at from public.search_logs','term','created_at desc'),
    ('staff','select id::text as id, name, role, phone, is_active, created_at from public.staff','name,phone,role','created_at desc')
  ) c(e, src, cols, ord) where c.e = p_entity;

  if src is null then raise exception 'جدول مش معروف' using errcode='22023'; end if;
  whr := case when q is null then 'true' else format('concat_ws('' '', %s) ilike %L', cols, '%'||q||'%') end;

  execute format('select count(*) from (%s) s where %s', src, whr) into tot;
  execute format('select coalesce(json_agg(t),''[]''::json) from (select * from (%s) s where %s order by %s limit %s offset %s) t',
                 src, whr, ord, greatest(1,least(coalesce(p_limit,50),500)), greatest(0,coalesce(p_offset,0)))
    into res;
  return json_build_object('total', tot, 'rows', res);
end $fn$;

create or replace function public.api_admin_row_archive(p_token text, p_entity text, p_id text, p_archive boolean)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; tbl text;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  tbl := case p_entity
           when 'leads' then 'leads'
           when 'visits' then 'site_visits'
           when 'searches' then 'search_logs'
           when 'ratings' then 'business_ratings'
           when 'submissions' then 'service_submissions'
           when 'emergency' then 'emergency_numbers'
         end;
  if tbl is null then raise exception 'الجدول ده مش بيدعم الأرشفة' using errcode='22023'; end if;
  execute format('update public.%I set archived_at = case when %L then now() else null end where id::text = %L', tbl, p_archive, p_id);
  return json_build_object('ok', true);
end $fn$;
