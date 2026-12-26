-- Disposable integration fixture. No real account data is read or changed.
-- Always run this ENTIRE file in one query. The test transaction rolls back.
begin;
do $$
declare
 actor uuid:=gen_random_uuid(); cid text:='pack-test-'||actor::text;
 buy_id uuid:=gen_random_uuid(); open_id uuid:=gen_random_uuid(); formal_id uuid:=gen_random_uuid();
 r jsonb; again jsonb; item_uid text; card_id text; rev bigint; sale_rev bigint;
begin
 insert into auth.users(id,email,email_confirmed_at) values(actor,'card-pack-smoke-'||actor::text||'@example.invalid',now());
 insert into public.tm_player_rosters(user_id,characters) values(actor,jsonb_build_array(jsonb_build_object('id',cid),null,null,null));
 insert into public.tm_beta_account_assets(user_id,snapshot)
 values(actor,jsonb_build_object('characters',jsonb_build_object(cid,jsonb_build_object('diamonds',30,'inventory','[]'::jsonb))));
 insert into public.tm_wallets(user_id,character_id,diamonds) values(actor,cid,20);
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
 if not public.tm_card_pack_status(cid) or not public.tm_card_pack_sale_status(cid) then raise exception 'smoke status'; end if;
 r:=public.tm_buy_card_pack_beta(cid,buy_id,1);
 if (r->>'diamonds')::integer<>20 or jsonb_array_length(r->'inventory')<>1 or (r->>'assetsRevision')::integer<>2 then raise exception 'smoke beta buy'; end if;
 item_uid:=r#>>'{inventory,0,uid}';
 again:=public.tm_buy_card_pack_beta(cid,buy_id,1);
 if again is distinct from r then raise exception 'smoke buy replay'; end if;
 begin
  perform public.tm_gm_card_pack_sale(false,0); raise exception 'smoke non-GM was permitted';
 exception when others then if sqlerrm<>'TM_GM_REQUIRED' then raise; end if; end;
 insert into public.tm_staff_roles(user_id,role) values(actor,'gm');
 r:=public.tm_gm_card_pack_sale(); sale_rev:=(r->>'revision')::bigint;
 r:=public.tm_gm_card_pack_sale(false,sale_rev);
 if public.tm_card_pack_sale_status(cid) then raise exception 'smoke sale disable'; end if;
 begin
  perform public.tm_buy_card_pack_beta(cid,gen_random_uuid(),2);raise exception 'smoke disabled beta sale was allowed';
 exception when others then if sqlerrm<>'TM_PACK_NOT_FOR_SALE' then raise; end if; end;
 begin
  perform public.tm_buy_diamond_shop_item(cid,990204,gen_random_uuid());raise exception 'smoke disabled formal sale was allowed';
 exception when others then if sqlerrm<>'TM_PACK_NOT_FOR_SALE' then raise; end if; end;
 again:=public.tm_buy_card_pack_beta(cid,buy_id,1);
 if (again->>'diamonds')::integer<>20 then raise exception 'smoke disabled buy replay'; end if;
 r:=public.tm_open_card_pack(cid,item_uid,open_id,2);card_id:=r->>'cardId';
 if not card_id=any(public.tm_card_pack_pool()) or jsonb_array_length(r->'inventory')<>0 or (r->>'assetsRevision')::integer<>3 then raise exception 'smoke open'; end if;
 again:=public.tm_open_card_pack(cid,item_uid,open_id,2);
 if again is distinct from r or (select count(*) from public.tm_monster_cards where user_id=actor and source='pack')<>1 then raise exception 'smoke open replay'; end if;
 perform public.tm_gm_card_pack_sale(true,sale_rev+1);
 r:=public.tm_buy_diamond_shop_item(cid,990204,formal_id);
 if (r->>'cost')::int<>10 or (r->>'diamondsAfter')::int<>10 then raise exception 'smoke formal wallet'; end if;
 select revision,snapshot#>>array['characters',cid,'inventory','0','uid'] into rev,item_uid from public.tm_beta_account_assets where user_id=actor;
 r:=public.tm_open_card_pack(cid,item_uid,gen_random_uuid(),rev);
 if not (r->>'cardId')=any(public.tm_card_pack_pool()) or jsonb_array_length(r->'inventory')<>0 or (select count(*) from public.tm_monster_cards where user_id=actor and source='pack')<>2 then raise exception 'smoke formal open'; end if;
end $$;
rollback;
select 'TM_CARD_PACK_SMOKE_OK' as status;
