-- 商城寵物星級、更名與晉級。請在 tianmo-shop-pets.sql、tianmo-offline-hunt.sql 之後執行，可重複執行。
-- 重跑上述任一檔案後，也要再執行本檔。既有寵物預設 0 星、原名，等級、經驗與資質不變。
begin;

create or replace function public.tm_shop_pet_max_xp(p_star integer) returns integer
language sql immutable set search_path='' as $$
 -- 0～6 星等級上限 50、50、50、55、60、65、80 的累積經驗（2026-12-25 新經驗表，和 monster-pet-collars.js 的 levelXp 一致）。
 select (array[12250,12250,12250,87250,282250,682250,2182250])[p_star+1];
$$;
revoke all on function public.tm_shop_pet_max_xp(integer) from public,anon,authenticated;

alter table public.tm_shop_pets add column if not exists star integer not null default 0;
alter table public.tm_shop_pets add column if not exists name text;
alter table public.tm_shop_pets drop constraint if exists tm_shop_pets_star_check;
alter table public.tm_shop_pets add constraint tm_shop_pets_star_check check (star between 0 and 6);
alter table public.tm_shop_pets drop constraint if exists tm_shop_pets_name_check;
alter table public.tm_shop_pets add constraint tm_shop_pets_name_check check (char_length(name) between 1 and 12);
alter table public.tm_shop_pets drop constraint if exists tm_shop_pets_xp_check;
alter table public.tm_shop_pets add constraint tm_shop_pets_xp_check check (xp between 0 and public.tm_shop_pet_max_xp(star));

-- 只改寫既有函式的經驗上限與回傳欄位。內容與預期不同時整份取消，不會留下一半的更新。
do $patch$
declare
 body text;
begin
 body:=pg_get_functiondef('public.tm_shop_pet_state(text,text,integer,uuid,integer)'::regprocedure);
 if position('tm_shop_pet_max_xp' in body)=0 then
  if position('xp<12250' in body)=0 or position('''xp'',pets.xp,' in body)=0 then raise exception 'TM_PET_STATE_VERSION'; end if;
  body:=replace(body,'xp<12250','xp<public.tm_shop_pet_max_xp(star)');
  body:=replace(body,'''xp'',pets.xp,','''xp'',pets.xp,''star'',pets.star,''name'',pets.name,');
  execute body;
 end if;
 if to_regprocedure('public.tm_offline_hunt(text,text,uuid,jsonb)') is not null then
  body:=pg_get_functiondef('public.tm_offline_hunt(text,text,uuid,jsonb)'::regprocedure);
  if position('tm_shop_pet_max_xp' in body)=0 then
   if position('12250-pet_xp' in body)=0 then raise exception 'TM_OFFLINE_HUNT_VERSION'; end if;
   body:=replace(body,'12250-pet_xp',
    '(select public.tm_shop_pet_max_xp(p.star) from public.tm_shop_pets p where p.user_id=actor and p.pet_id=shop_id)-pet_xp');
   execute body;
  end if;
 end if;
end $patch$;

create or replace function public.tm_rename_shop_pet(p_character_id text,p_pet_id integer,p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_shop_pet_actor(p_character_id);
 wanted text:=nullif(regexp_replace(btrim(coalesce(p_name,'')),'\s+',' ','g'),'');
begin
 if char_length(wanted)>12 or wanted ~ '[<>&^|"''\\[:cntrl:]]' then raise exception 'TM_PET_NAME'; end if;
 perform pg_advisory_xact_lock(hashtextextended('shop-pets:'||actor::text,0));
 update public.tm_shop_pets set name=wanted where user_id=actor and pet_id=p_pet_id;
 if not found then raise exception 'TM_PET_NOT_OWNED'; end if;
 return public.tm_shop_pet_state(p_character_id);
end; $$;

-- 主寵與材料可混用商城寵物（資料表）和項圈寵物（帳號資產的 tdj.pets）。
create or replace function public.tm_promote_shop_pet(
 p_character_id text,p_target integer,p_star integer,p_sources integer[],p_assets_revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_shop_pet_actor(p_character_id);
 main public.tm_shop_pets%rowtype;
 assets public.tm_beta_account_assets%rowtype;
 -- 依序為 1～6 星的材料數量、金幣、魔法娃娃成長藥劑。
 needed integer:=(array[3,2,3,4,5,6])[p_star+1];
 costs bigint[]:=array[
  (array[10000000,10000000,20000000,30000000,40000000,50000000])[p_star+1],
  (array[100,100,200,500,1000,3000])[p_star+1]];
 keys text[]:=array['etcitem:40308','etcitem:60219'];
 bag jsonb;
 kept jsonb;
 entry jsonb;
 remaining bigint;
 taken bigint;
 used integer:=0;
 shop_ids integer[];
 collars jsonb;
 record jsonb;
 changed jsonb:='{}';
 pet_key text;
 cid text;
 target_shop boolean:=p_target between 980801 and 980808 or p_target>=1000000;
begin
 if p_star is null or p_star not between 0 and 5 or p_target is null or p_sources is null
  or cardinality(p_sources)<>needed or p_target=any(p_sources)
  or (select count(distinct source) from unnest(p_sources) source)<>needed then raise exception 'TM_PET_INVALID'; end if;
 perform pg_advisory_xact_lock(hashtextextended('shop-pets:'||actor::text,0));
 select coalesce(array_agg(source),'{}') into shop_ids from unnest(p_sources) source
  where source between 980801 and 980808 or source>=1000000;
 -- 星級不符代表這次晉級已經完成，重送不會再扣一次材料。
 if target_shop then
  select * into main from public.tm_shop_pets where user_id=actor and pet_id=p_target for update;
  if main.pet_id is null then raise exception 'TM_PET_NOT_OWNED'; end if;
  if main.star<>p_star or main.xp<public.tm_shop_pet_max_xp(p_star) then raise exception 'TM_PET_INVALID'; end if;
 end if;
 if exists(select from public.tm_shop_pets pet,public.tm_player_rosters r,jsonb_array_elements(r.characters) slot
   where pet.user_id=actor and r.user_id=actor and slot->>'id'=pet.character_id
   and (pet.pet_id=any(p_sources) or pet.pet_id=p_target and pet.character_id<>p_character_id))
  then raise exception 'TM_PET_BUSY'; end if;

 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 bag:=assets.snapshot#>array['characters',p_character_id,'inventory'];
 if assets.user_id is null or assets.revision is distinct from p_assets_revision or jsonb_typeof(bag) is distinct from 'array'
  then raise exception 'TM_PET_SYNC'; end if;
 collars:=coalesce(assets.snapshot#>array['characters',p_character_id,'tdj','pets'],'{}');
 for pet_key in select source::text from unnest(p_sources) source where source<>all(shop_ids)
  union all select p_target::text where not target_shop loop
  record:=collars->pet_key;
  if record is null or coalesce((record->>'absorbed')::boolean,false) or coalesce((record->>'star')::integer,0)<>p_star
   or coalesce((record->>'xp')::bigint,0)<public.tm_shop_pet_max_xp(p_star)
   or pet_key<>p_target::text and p_star=5 and coalesce((record->>'aptitude')::integer,0)<80 then raise exception 'TM_PET_INVALID'; end if;
  -- 材料不可出戰。主寵可由目前角色出戰，不可由其他角色使用。
  if exists(select from jsonb_each(assets.snapshot->'characters') c
    where (c.key<>p_character_id or pet_key<>p_target::text)
    and jsonb_typeof(c.value#>'{tdj,petActives}')='array' and c.value#>'{tdj,petActives}' @> to_jsonb(pet_key::integer))
   then raise exception 'TM_PET_BUSY'; end if;
  changed:=changed||jsonb_build_object(pet_key,case when pet_key=p_target::text
   then record||jsonb_build_object('star',p_star+1) else '{"absorbed":true}'::jsonb end);
 end loop;
 for i in 1..2 loop
  remaining:=costs[i];
  kept:='[]';
  for entry in select value from jsonb_array_elements(bag) with ordinality rows(value,ord) order by ord loop
   if remaining>0 and entry->>'key'=keys[i] and entry->>'slot' is null then
    taken:=least(remaining,(entry->>'count')::bigint);
    remaining:=remaining-taken;
    if (entry->>'count')::bigint=taken then continue; end if;
    entry:=jsonb_set(entry,'{count}',to_jsonb((entry->>'count')::bigint-taken));
   end if;
   kept:=kept||jsonb_build_array(entry);
  end loop;
  if remaining>0 then raise exception 'TM_PET_COST'; end if;
  bag:=kept;
 end loop;

 delete from public.tm_shop_pets where user_id=actor and pet_id=any(shop_ids) and star=p_star
  and xp>=public.tm_shop_pet_max_xp(p_star) and (p_star<5 or aptitude>=80);
 get diagnostics used=row_count;
 if used<>cardinality(shop_ids) then raise exception 'TM_PET_INVALID'; end if;
 if target_shop then update public.tm_shop_pets set star=p_star+1 where user_id=actor and pet_id=p_target; end if;
 -- 項圈寵物由帳號內所有角色共用，每份紀錄都要更新。
 for cid in select key from jsonb_each(assets.snapshot->'characters') where jsonb_typeof(value->'tdj')='object' loop
  if changed='{}'::jsonb then exit; end if;
  assets.snapshot:=jsonb_set(assets.snapshot,array['characters',cid,'tdj','pets'],
   coalesce(assets.snapshot#>array['characters',cid,'tdj','pets'],'{}')||changed);
 end loop;
 update public.tm_beta_account_assets set revision=revision+1,updated_at=now(),
  snapshot=jsonb_set(assets.snapshot,array['characters',p_character_id,'inventory'],bag)
 where user_id=actor returning * into assets;
 return jsonb_build_object('inventory',bag,'petRecords',changed,'assetsRevision',assets.revision,'pets',public.tm_shop_pet_state(p_character_id));
end; $$;

revoke all on function public.tm_rename_shop_pet(text,integer,text),
 public.tm_promote_shop_pet(text,integer,integer,integer[],bigint) from public,anon,authenticated;
grant execute on function public.tm_rename_shop_pet(text,integer,text),
 public.tm_promote_shop_pet(text,integer,integer,integer[],bigint) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_PET_XP_V2' as feature,public.tm_shop_pet_max_xp(6) as max_xp;
