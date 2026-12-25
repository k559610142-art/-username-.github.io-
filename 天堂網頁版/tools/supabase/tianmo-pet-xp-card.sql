-- 寵物經驗卡（商城寵物）。請在 tianmo-shop-pets.sql、tianmo-pet-promotion.sql 之後執行，可重複執行。
-- 項圈寵物由遊戲端存檔處理，不經過這裡。數值須與 data/monster-pet-collars.js 的 xpCards 一致。
begin;
do $check$
begin
 if to_regprocedure('public.tm_shop_pet_max_xp(integer)') is null then
  raise exception '請先執行 tianmo-pet-promotion.sql（TM_PET_XP_V2）';
 end if;
 if public.tm_shop_pet_max_xp(6)<>2182250 then
  raise exception '請先重新執行最新的 tianmo-pet-promotion.sql（TM_PET_XP_V2）';
 end if;
end $check$;

create or replace function public.tm_use_pet_xp_card(
 p_character_id text,p_pet_id integer,p_item text,p_count integer,p_assets_revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_shop_pet_actor(p_character_id);
 amount bigint:=case p_item when 'etcitem:990911' then 100 when 'etcitem:990912' then 200 when 'etcitem:990913' then 500 end;
 pet public.tm_shop_pets%rowtype;
 assets public.tm_beta_account_assets%rowtype;
 bag jsonb;
 kept jsonb:='[]';
 entry jsonb;
 remaining bigint:=p_count;
 taken bigint;
 top bigint;
begin
 if amount is null or p_count is null or p_count not between 1 and 100000 then raise exception 'TM_FORMAT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('shop-pets:'||actor::text,0));
 select * into pet from public.tm_shop_pets where user_id=actor and pet_id=p_pet_id for update;
 if pet.pet_id is null then raise exception 'TM_PET_NOT_OWNED'; end if;
 -- 必須先收回；其他角色使用中也不行。
 if exists(select from public.tm_player_rosters r,jsonb_array_elements(r.characters) slot
  where r.user_id=actor and slot->>'id'=pet.character_id) then raise exception 'TM_PET_BUSY'; end if;
 top:=public.tm_shop_pet_max_xp(pet.star);
 -- 滿級不可使用，也不接受整張都用不到的多餘卡片。
 if pet.xp+amount*(p_count-1)>=top then raise exception 'TM_PET_MAX'; end if;

 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 bag:=assets.snapshot#>array['characters',p_character_id,'inventory'];
 if assets.user_id is null or assets.revision is distinct from p_assets_revision or jsonb_typeof(bag) is distinct from 'array'
  then raise exception 'TM_PET_SYNC'; end if;
 for entry in select value from jsonb_array_elements(bag) with ordinality rows(value,ord) order by ord loop
  if remaining>0 and entry->>'key'=p_item and entry->>'slot' is null then
   taken:=least(remaining,(entry->>'count')::bigint);
   remaining:=remaining-taken;
   if (entry->>'count')::bigint=taken then continue; end if;
   entry:=jsonb_set(entry,'{count}',to_jsonb((entry->>'count')::bigint-taken));
  end if;
  kept:=kept||jsonb_build_array(entry);
 end loop;
 if remaining>0 then raise exception 'TM_PET_CARD'; end if;

 update public.tm_shop_pets set xp=least(top,pet.xp+amount*p_count) where user_id=actor and pet_id=p_pet_id;
 update public.tm_beta_account_assets set revision=revision+1,updated_at=now(),
  snapshot=jsonb_set(assets.snapshot,array['characters',p_character_id,'inventory'],kept)
 where user_id=actor returning * into assets;
 return jsonb_build_object('inventory',kept,'assetsRevision',assets.revision,'pets',public.tm_shop_pet_state(p_character_id));
end; $$;
revoke all on function public.tm_use_pet_xp_card(text,integer,text,integer,bigint) from public,anon,authenticated;
grant execute on function public.tm_use_pet_xp_card(text,integer,text,integer,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_PET_XP_CARD_V1' as feature;
