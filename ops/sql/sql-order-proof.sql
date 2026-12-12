-- إثبات التسليم للأوردر (عمود جديد nullable + RPC للحفظ) — لا يوجد أي تغيير على داتا موجودة
alter table public.ds_orders add column if not exists delivery_proof_url text;

create or replace function public.api_admin_order_proof(p_token text, p_id uuid, p_url text)
returns json
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare v public.staff;
begin
  v := public.staff_auth(p_token);
  if v.role <> 'admin' then raise exception 'مش مسموح' using errcode='42501'; end if;
  update public.ds_orders set delivery_proof_url = nullif(btrim(coalesce(p_url,'')),'') where id = p_id;
  return json_build_object('ok', true);
end $fn$;
