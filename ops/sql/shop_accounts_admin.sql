-- ===== حساب دخول المحل (من لوحة التحكم) =====
-- بيدير حساب الدخول بتاع كل محل في لوحة المحل (staff.role = 'shop').
-- آمن لو اتشغل أكتر من مرة.

create or replace function public.api_admin_shop_accounts(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; res json;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  select coalesce(json_agg(x),'[]'::json) into res from (
    select s.id as staff_id, s.business_id, s.name, s.phone, coalesce(s.is_active,false) as is_active,
           (coalesce(s.pin_hash,'') <> '' and not coalesce(s.must_set_password,false)) as has_password,
           s.created_at
      from public.staff s
     where s.role = 'shop' and s.business_id is not null and not coalesce(s.is_demo,false)
     order by s.created_at) x;
  return res;
end $f$;

create or replace function public.api_admin_shop_account_save(p_token text, p_business_id uuid,
  p_name text default null, p_phone text default null, p_password text default null,
  p_is_active boolean default true)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare v public.staff; ph text; sid uuid; created boolean := false; bname text;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if p_business_id is null then raise exception 'اختار المحل الأول' using errcode='22023'; end if;

  select b.name into bname from public.businesses b where b.id = p_business_id;
  if bname is null then raise exception 'المحل مش موجود' using errcode='P0002'; end if;

  ph := regexp_replace(coalesce(p_phone,''),'\D','','g');
  if ph like '20%' then ph := '0' || substr(ph,3); end if;
  if ph !~ '^01[0-9]{9}$' then
    raise exception 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' using errcode='22023';
  end if;

  select s.id into sid from public.staff s
   where s.business_id = p_business_id and s.role = 'shop' and not coalesce(s.is_demo,false)
   order by s.created_at limit 1;

  if sid is null then
    if length(coalesce(p_password,'')) < 6 then
      raise exception 'كلمة السر لازم 6 حروف أو أرقام على الأقل' using errcode='22023';
    end if;
    if exists (select 1 from public.staff s where s.phone = ph) then
      raise exception 'الرقم ده مستخدم في حساب تاني' using errcode='23505';
    end if;
    insert into public.staff(role,name,phone,pin_hash,is_active,is_demo,business_id,must_set_password)
    values ('shop', coalesce(nullif(btrim(coalesce(p_name,'')),''), bname), ph,
            extensions.crypt(p_password, extensions.gen_salt('bf')), coalesce(p_is_active,true), false,
            p_business_id, false)
    returning id into sid;
    created := true;
  else
    if exists (select 1 from public.staff s where s.phone = ph and s.id <> sid) then
      raise exception 'الرقم ده مستخدم في حساب تاني' using errcode='23505';
    end if;
    update public.staff
       set name = coalesce(nullif(btrim(coalesce(p_name,'')),''), name),
           phone = ph,
           is_active = coalesce(p_is_active, is_active),
           pin_hash = case when length(coalesce(p_password,'')) >= 6
                           then extensions.crypt(p_password, extensions.gen_salt('bf'))
                           else pin_hash end,
           must_set_password = case when length(coalesce(p_password,'')) >= 6 then false
                                    else must_set_password end
     where id = sid;
  end if;

  return json_build_object('ok',true,'staff_id',sid,'phone',ph,'created',created);
end $f$;

grant execute on function public.api_admin_shop_accounts(text) to anon, authenticated;
grant execute on function public.api_admin_shop_account_save(text,uuid,text,text,text,boolean) to anon, authenticated;
