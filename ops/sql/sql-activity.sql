-- آخر الأحداث (Activity feed) — قراءة فقط
create or replace function public.api_admin_activity(p_token text, p_limit int default 30)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x order by x.at desc),'[]'::json) into res from (
    select * from (
      select 'lead'::text as kind, coalesce(l.name,'تسجيل جديد') as title,
             coalesce(nullif(l.business_name,''), l.phone, '') as sub, l.created_at as at,
             case when l.lead_type='business' then 'reqs' else 'verify' end as tab,
             l.id::text as ref
        from public.leads l
      union all
      select 'shop', b.name, coalesce(b.phone,''), b.created_at, 'shops', b.id::text
        from public.businesses b
      union all
      select 'order', 'أوردر ' || o.code, coalesce(o.customer_name,'') || ' · ' || coalesce(o.total,0) || ' ج',
             o.created_at, 'orders', o.id::text
        from public.ds_orders o
      union all
      select 'order_status', 'أوردر ' || o.code || ' بقى ' || o.status, coalesce(o.customer_name,''),
             coalesce(o.delivered_at, o.accepted_at, o.assigned_at, o.rejected_at), 'orders', o.id::text
        from public.ds_orders o
       where coalesce(o.delivered_at, o.accepted_at, o.assigned_at, o.rejected_at) is not null
      union all
      select 'rating', 'تقييم ' || r.stars || ' نجوم', coalesce(b2.name,''), r.created_at, 'rate', r.id::text
        from public.business_ratings r left join public.businesses b2 on b2.id = r.business_id
      union all
      select 'offer', 'عرض: ' || coalesce(o2.title,''), coalesce(o2.status,''), o2.created_at, 'offers', o2.id::text
        from public.shop_offers o2
      union all
      select 'verify', 'اتوثّق حساب', coalesce(nullif(p.name,''), p.phone, ''), p.verified_at, 'verify', p.id::text
        from public.profiles p where p.verified_at is not null
      union all
      select 'notif', 'إشعار: ' || coalesce(n.title,''), coalesce(n.body,''), n.created_at, 'notif', n.id::text
        from public.notifications n
    ) u
    order by u.at desc nulls last
    limit greatest(1, least(coalesce(p_limit,30), 200))
  ) x;
  return res;
end $fn$;
