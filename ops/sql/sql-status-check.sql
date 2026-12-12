-- توسيع قيد الحالات ليشمل «قيد التنفيذ» (الحالات القديمة زي ما هي، مفيش تغيير على أي صف)
alter table public.ds_orders drop constraint if exists ds_orders_status_check;
alter table public.ds_orders add constraint ds_orders_status_check
  check (status = any (array['new','accepted','in_progress','on_way','done','rejected']));
