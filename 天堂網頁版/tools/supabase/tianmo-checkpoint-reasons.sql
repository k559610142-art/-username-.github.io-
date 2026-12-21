do $patch$
declare src text:=pg_get_functiondef('public.tm_sync_character_checkpoint(text,bigint,bigint,jsonb)'::regprocedure);
begin
 if strpos(src,'vitalsAssetRevision')=0 then raise exception 'Update online vitals first'; end if;
 if strpos(src,quote_literal('角色狀態欄位格式錯誤'))>0 then
 execute replace(src,quote_literal('角色狀態欄位格式錯誤'),$reason$case
 when jsonb_typeof(p_checkpoint)<>'object' then '角色狀態非物件'
 when pg_column_size(p_checkpoint)>8192 then '角色狀態超過8192位元組'
 when not (p_checkpoint ?& array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats']) then '角色狀態缺少必要欄位'
 when p_checkpoint-array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats','vitalsAssetRevision'] <> '{}'::jsonb then '角色狀態含未知欄位'
 when jsonb_typeof(p_checkpoint->'statAllocations')<>'array' then 'statAllocations 格式錯誤'
 when jsonb_typeof(p_checkpoint->'elixirStats')<>'array' then 'elixirStats 格式錯誤'
 when jsonb_typeof(p_checkpoint->'vitalGrowth') not in ('object','null') then 'vitalGrowth 格式錯誤'
 else '角色數值格式錯誤 '||coalesce((select string_agg(k,',') from unnest(array['mapId','x','y','hp','mp','maxHp','maxMp']) k where jsonb_typeof(p_checkpoint->k) is distinct from 'number' or (p_checkpoint->>k)!~'^[0-9]{1,7}$'),'')
 end$reason$);
 elsif strpos(src,'角色數值格式錯誤')=0 then raise exception 'Unexpected validator'; end if;
end $patch$;
