-- تعديل فعلي لأرقام الطوارئ وطلبات الخدمة (بدون أي حذف)
create or replace function public.api_admin_emergency_save(
  p_token text, p_id bigint, p_name text, p_number text, p_sort integer, p_active boolean)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff; nid bigint;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if coalesce(btrim(coalesce(p_name,'')),'')='' or coalesce(btrim(coalesce(p_number,'')),'')='' then
    raise exception 'الاسم والرقم مطلوبين' using errcode='22023';
  end if;
  if p_id is null then
    insert into public.emergency_numbers(name, number, sort_order, is_active)
    values (btrim(p_name), btrim(p_number), coalesce(p_sort,0), coalesce(p_active,true))
    returning id into nid;
  else
    update public.emergency_numbers
       set name=btrim(p_name), number=btrim(p_number),
           sort_order=coalesce(p_sort,0), is_active=coalesce(p_active,true)
     where id=p_id returning id into nid;
  end if;
  insert into public.admin_audit(staff_id, staff_name, action, entity, entity_id, detail)
  values (v.id, v.name, 'save_emergency', 'emergency_numbers', nid::text, jsonb_build_object('name',p_name));
  return json_build_object('ok', true, 'id', nid);
end $fn$;

create or replace function public.api_admin_submission_update(
  p_token text, p_id uuid, p_status text, p_note text)
returns json
language plpgsql security definer set search_path to 'public'
as $fn$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  if p_status not in ('new','reviewing','approved','rejected') then
    raise exception 'حالة غير معروفة' using errcode='22023';
  end if;
  update public.service_submissions
     set status = p_status, review_note = p_note, reviewed_by = v.id, reviewed_at = now()
   where id = p_id;
  insert into public.admin_audit(staff_id, staff_name, action, entity, entity_id, detail)
  values (v.id, v.name, 'update_submission', 'service_submissions', p_id::text, jsonb_build_object('status',p_status));
  return json_build_object('ok', true);
end $fn$;
