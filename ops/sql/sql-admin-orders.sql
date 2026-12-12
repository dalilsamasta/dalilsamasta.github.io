-- لوحة التحكم v2 — قراءة الأوردرات للأدمن (قراءة فقط)
-- لا يوجد أي تغيير على الجداول أو الداتا

create or replace function public.api_admin_orders(
  p_token text,
  p_status text default 'all',
  p_q text default null,
  p_limit int default 50,
  p_offset int default 0
) returns json
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare v public.staff; res json; q text;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  q := nullif(btrim(coalesce(p_q,'')),'');
  select json_build_object(
    'total', (
      select count(*) from public.ds_orders o
        left join public.businesses b on b.id = o.business_id
       where (coalesce(p_status,'all')='all' or o.status = p_status)
         and (q is null or o.code ilike '%'||q||'%' or o.customer_name ilike '%'||q||'%'
              or o.customer_phone ilike '%'||q||'%' or b.name ilike '%'||q||'%')
    ),
    'counts', (
      select json_build_object(
        'all', count(*),
        'new', count(*) filter (where status='new'),
        'accepted', count(*) filter (where status='accepted'),
        'on_way', count(*) filter (where status='on_way'),
        'done', count(*) filter (where status='done'),
        'rejected', count(*) filter (where status='rejected'))
        from public.ds_orders
    ),
    'rows', (
      select coalesce(json_agg(x order by x.created_at desc), '[]'::json) from (
        select o.id, o.code, o.status, o.total, o.subtotal, o.delivery_fee, o.payment_method,
               o.customer_name, o.customer_phone, o.address, o.created_at, o.delivered_at,
               b.name as business_name, d.name as driver_name
          from public.ds_orders o
          left join public.businesses b on b.id = o.business_id
          left join public.staff d on d.id = o.driver_id
         where (coalesce(p_status,'all')='all' or o.status = p_status)
           and (q is null or o.code ilike '%'||q||'%' or o.customer_name ilike '%'||q||'%'
                or o.customer_phone ilike '%'||q||'%' or b.name ilike '%'||q||'%')
         order by o.created_at desc
         limit greatest(1, least(coalesce(p_limit,50), 500))
        offset greatest(0, coalesce(p_offset,0))
      ) x
    )
  ) into res;
  return res;
end $fn$;

create or replace function public.api_admin_order(p_token text, p_id uuid)
returns json
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select json_build_object(
    'order', (select to_json(o) from public.ds_orders o where o.id = p_id),
    'business', (select json_build_object('id',b.id,'name',b.name,'phone',b.phone,'whatsapp',b.whatsapp,'address',b.address,'image_url',b.image_url,'slug',b.slug)
                   from public.businesses b join public.ds_orders o on o.business_id = b.id where o.id = p_id),
    'driver', (select json_build_object('id',d.id,'name',d.name,'phone',d.phone)
                 from public.staff d join public.ds_orders o on o.driver_id = d.id where o.id = p_id),
    'items', (select coalesce(json_agg(json_build_object('name',i.name,'qty',i.qty,'price',i.price) order by i.name),'[]'::json)
                from public.ds_order_items i where i.order_id = p_id),
    'payment', (select to_json(p) from public.order_payments p
                 join public.ds_orders o on o.code = p.order_code where o.id = p_id limit 1)
  ) into res;
  return res;
end $fn$;
