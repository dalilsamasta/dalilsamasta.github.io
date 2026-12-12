-- ربط المناديب الحاليين بمكتب مشواري (تحديث 3 صفوف فقط، بدون مسح، قابل للرجوع)
update public.staff
   set office_id = (select s.id from public.staff s where s.role = 'office' order by s.created_at limit 1)
 where role = 'driver'
   and office_id is null;

select role, count(*) as total, count(office_id) as linked from public.staff group by role order by role;
