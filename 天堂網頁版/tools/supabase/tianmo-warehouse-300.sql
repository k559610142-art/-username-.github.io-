-- Patch the installed routines without replacing later account or GM fixes.
do $warehouse$
declare
  r record;
  fn regprocedure;
  src text;
begin
  for r in select * from (values
    ('public.tm_sync_beta_account_assets(bigint,jsonb)','jsonb_array_length(bag)>',true),
    ('public.tm_deliver_gm_warehouse(uuid)','jsonb_array_length(storage)+amount>',true),
    ('public.tm_gm_action(uuid,text,jsonb)','jsonb_array_length(warehouse)+amount<=',false)
  ) as limits(signature,expression,required)
  loop
    fn:=to_regprocedure(r.signature);
    src:=pg_get_functiondef(fn);
    if strpos(src,r.expression||'250')>0 then
      execute replace(src,r.expression||'250',r.expression||'300');
    elsif r.required and (fn is null or strpos(src,r.expression||'300')=0) then
      raise exception 'Unexpected warehouse validation in %',r.signature;
    end if;
  end loop;
end $warehouse$;
