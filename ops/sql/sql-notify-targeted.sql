-- إشعارات مستهدفة: أعمدة target/zone_id على notifications + RPCs معاينة وإرسال
alter table public.notifications add column if not exists target text;
alter table public.notifications add column if not exists zone_id uuid;

create or replace function public.api_admin_notify_preview(p_token text, p_audience text default 'all', p_zone_id uuid default null)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; aud text; devs int; web int;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  aud := coalesce(nullif(btrim(p_audience),''),'all');
  if aud in ('all','customers') then
    select count(*) into devs from public.fcm_tokens t
     where coalesce(t.is_active,true)
       and (p_zone_id is null or exists (
             select 1 from public.addresses a
              where a.device_id = t.device_id and a.zone_id = p_zone_id));
  else
    devs := 0;
  end if;
  if aud in ('all','drivers','shops','office') then
    select count(*) into web from public.push_subscriptions s
     where aud = 'all' or s.role = case aud when 'drivers' then 'driver' when 'shops' then 'shop' when 'office' then 'office' else s.role end;
  else
    web := 0;
  end if;
  return json_build_object('audience', aud, 'devices', coalesce(devs,0), 'web', coalesce(web,0));
end $fn$;

create or replace function public.api_admin_notify_targeted(
  p_token text, p_title text, p_body text, p_kind text default 'broadcast',
  p_audience text default 'all', p_zone_id uuid default null)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; nid bigint; aud text; devs int; k text;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_title,'')),'') = '' or coalesce(btrim(coalesce(p_body,'')),'') = '' then
    raise exception 'العنوان والنص مطلوبين' using errcode='22023';
  end if;
  k := lower(btrim(coalesce(p_kind,''))); if k = '' then k := 'broadcast'; end if;
  aud := coalesce(nullif(btrim(p_audience),''),'all');
  select count(*) into devs from public.fcm_tokens t
   where coalesce(t.is_active,true)
     and (p_zone_id is null or exists (
           select 1 from public.addresses a where a.device_id = t.device_id and a.zone_id = p_zone_id));
  insert into public.notifications(title, body, created_by, kind, target, zone_id)
  values (btrim(p_title), btrim(p_body), v.name, k, aud, p_zone_id)
  returning id into nid;
  insert into public.admin_audit(staff_id, staff_name, action, entity, entity_id, detail)
  values (v.id, v.name, 'send_notification', 'notifications', nid::text,
          jsonb_build_object('audience', aud, 'zone', p_zone_id, 'devices', devs));
  return json_build_object('ok', true, 'id', nid, 'devices', devs);
end $fn$;
