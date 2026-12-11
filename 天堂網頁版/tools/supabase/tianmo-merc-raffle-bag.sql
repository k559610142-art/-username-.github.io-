begin;

-- Run after the account-shared mercenary points migration.
create or replace function public.tm_deliver_merc_raffle_to_bag(
 p_character_id text,p_assets_revision bigint,p_request_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_merc_actor(p_character_id);
 receipt jsonb:='{}'::jsonb;
 tickets integer;
 assets public.tm_beta_account_assets%rowtype;
 bag jsonb;
 bag_path text[]:=array['characters',p_character_id,'inventory'];
 stack_index integer;
begin
 if p_request_id is not null then
  receipt:=public.tm_redeem_merc_raffle_ticket(p_character_id,p_request_id);
 end if;
 select w.tickets into tickets from public.tm_wallets w
  where w.user_id=actor and w.character_id=p_character_id for update;
 if coalesce(tickets,0)=0 then return receipt||jsonb_build_object('delivered',0); end if;

 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 bag:=assets.snapshot#>bag_path;
 if assets.revision is null or p_assets_revision is distinct from assets.revision
  or jsonb_typeof(bag) is distinct from 'array' then raise exception 'TM_MERC_SYNC'; end if;
 select (n-1)::integer into stack_index
 from jsonb_array_elements(bag) with ordinality as i(item,n)
 where item->>'key'='etcitem:990105' and item->>'slot' is null
  and coalesce(item->>'enchant','0')='0'
  and coalesce(item->>'bless','1')='1'
  and (item->>'count')::bigint between 1 and 2147483647-tickets
 order by n limit 1;
 if found then
  bag:=jsonb_set(bag,array[stack_index::text,'count'],to_jsonb((bag->stack_index->>'count')::bigint+tickets));
 else
  if jsonb_array_length(bag)>=200 then raise exception 'TM_MERC_BAG_FULL'; end if;
  bag:=bag||jsonb_build_array(jsonb_build_object('uid',gen_random_uuid(),'key','etcitem:990105','count',tickets,'slot',null));
 end if;
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,bag_path,bag),
  revision=revision+1,updated_at=now() where user_id=actor;
 update public.tm_wallets set tickets=0 where user_id=actor and character_id=p_character_id;
 return receipt||jsonb_build_object('delivered',tickets);
end;
$$;

revoke all on function public.tm_deliver_merc_raffle_to_bag(text,bigint,uuid) from public,anon,authenticated;
grant execute on function public.tm_deliver_merc_raffle_to_bag(text,bigint,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
