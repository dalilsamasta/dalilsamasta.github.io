-- ============================================================
-- إشعار العميل بعد تقييم محل (business_ratings → notifications + push-fcm)
-- نفس أسلوب تريجر الأوردر: مفيش exception بيوقف التقييم.
-- ============================================================
create or replace function public.ds_ratings_customer_push()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  hdrs jsonb; v_title text; v_body text; v_nid bigint; v_dev text; v_shop text;
begin
  if tg_op = 'UPDATE' and NEW.stars is not distinct from OLD.stars then
    return NEW;
  end if;

  v_dev := nullif(btrim(coalesce(NEW.device_id,'')),'');
  select b.name into v_shop from public.businesses b where b.id = NEW.business_id;
  v_shop := coalesce(v_shop,'المحل');

  v_title := 'شكرًا لتقييمك';
  v_body  := 'تقييمك لمحل ' || v_shop || ' اتسجل. رأيك بيساعد الناس تختار صح.';

  begin
    insert into public.notifications(title,body,is_active,created_by,device_id,kind,push_sent,push_error)
    values (v_title, v_body, true, 'rating', v_dev, 'rating',
            (v_dev is not null), case when v_dev is null then 'no_device' else null end)
    returning id into v_nid;
  exception when others then
    raise warning 'rating notif log failed: %', sqlerrm;
    return NEW;
  end;

  if v_dev is null then return NEW; end if;

  begin
    hdrs := jsonb_build_object('Content-Type','application/json',
      'Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k');
    perform net.http_post(
      url := 'https://gqpaeycopasvkyqziivt.supabase.co/functions/v1/push-fcm',
      body := jsonb_build_object('title', v_title, 'body', v_body, 'device_id', v_dev,
                                 'data', jsonb_build_object('type','rating','business_id', NEW.business_id::text)),
      headers := hdrs, timeout_milliseconds := 5000);
  exception when others then
    update public.notifications set push_sent=false, push_error=sqlerrm where id = v_nid;
    raise warning 'rating push failed: %', sqlerrm;
  end;

  return NEW;
end $function$;

drop trigger if exists ds_ratings_customer_push_tg on public.business_ratings;
create trigger ds_ratings_customer_push_tg
after insert or update of stars on public.business_ratings
for each row execute function public.ds_ratings_customer_push();
