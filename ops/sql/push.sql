-- Web Push (VAPID) for office new-order notifications
-- applied to project gqpaeycopasvkyqziivt on 2026-12-10

-- table
create table if not exists public.push_subscriptions (id bigint not null, staff_id uuid, endpoint text not null, p256dh text not null, auth text not null, ua text, created_at timestamp with time zone not null, last_ok_at timestamp with time zone);
alter table public.push_subscriptions enable row level security;

-- trigger
CREATE TRIGGER ds_orders_push_tg AFTER INSERT ON public.ds_orders FOR EACH ROW EXECUTE FUNCTION ds_orders_push()


CREATE OR REPLACE FUNCTION public.api_push_count(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.staff; n int;
begin
  v := public.staff_auth(p_token);
  select count(*) into n from public.push_subscriptions where staff_id=v.id;
  return json_build_object('ok',true,'count',n);
end $function$;

CREATE OR REPLACE FUNCTION public.api_push_subscribe(p_token text, p_endpoint text, p_p256dh text, p_auth text, p_ua text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role not in ('office','admin') then raise exception 'مش مسموح' using errcode='42501'; end if;
  insert into public.push_subscriptions(staff_id, endpoint, p256dh, auth, ua)
  values (v.id, p_endpoint, p_p256dh, p_auth, p_ua)
  on conflict (endpoint) do update set staff_id=excluded.staff_id, p256dh=excluded.p256dh, auth=excluded.auth, ua=excluded.ua;
  return json_build_object('ok',true);
end $function$;

CREATE OR REPLACE FUNCTION public.api_push_unsubscribe(p_token text, p_endpoint text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  delete from public.push_subscriptions where endpoint=p_endpoint and staff_id=v.id;
  return json_build_object('ok',true);
end $function$;

CREATE OR REPLACE FUNCTION public.ds_orders_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    perform net.http_post(
      url := 'https://gqpaeycopasvkyqziivt.supabase.co/functions/v1/push-new-order',
      body := jsonb_build_object('type','INSERT','table','ds_orders','record',row_to_json(NEW)),
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k'),
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'push hook failed: %', sqlerrm;
  end;
  return NEW;
end $function$;
