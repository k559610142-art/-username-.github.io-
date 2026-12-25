-- 護身符欄位：讓穿戴護身符（耶誕鈴鐺）的角色可以登錄傭兵。請在 tianmo-account-trade-safety.sql 之後執行，可重複執行。
-- 只在既有函式的欄位清單加入三個護身符欄位。內容與預期不同時整份取消。
begin;
do $patch$
declare
 fn regprocedure:=to_regprocedure('public.tm_merc_equipment_snapshot(jsonb,boolean)');
 body text;
begin
 if fn is null then raise exception '請先執行 tianmo-account-trade-safety.sql'; end if;
 body:=pg_get_functiondef(fn);
 if position('''talisman3''' in body)=0 then
  if position('''shield'',''necklace'',''belt''' in body)=0 then raise exception 'TM_MERC_SNAPSHOT_VERSION'; end if;
  execute replace(body,'''shield'',''necklace'',''belt''','''shield'',''talisman'',''talisman2'',''talisman3'',''necklace'',''belt''');
 end if;
end $patch$;
commit;
select 'TM_TALISMAN_SLOTS_V1' as feature;
