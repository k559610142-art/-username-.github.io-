-- Match the visible 50 messages in tm_get_gm_inbox. Read IDs stay on the client.
begin;
create or replace function public.tm_gm_inbox_summary()
returns jsonb
language sql stable security definer set search_path=''
as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'claimable',m.claimable)
   order by m.claimable desc,m.sent_at desc,m.id desc),'[]'::jsonb)
 from (
  select d.request_id as id,d.claim_by_mail and not d.delivered as claimable,
         a.created_at as sent_at
  from public.tm_gm_warehouse_deliveries d
  join public.tm_gm_actions a on a.request_id=d.request_id
  where d.user_id=(select auth.uid()) and a.kind='gift'
   and not exists (
    select 1 from public.tm_gm_inbox_dismissals hidden
    where hidden.request_id=d.request_id and hidden.user_id=d.user_id
   )
  order by claimable desc,a.created_at desc,d.request_id desc
  limit 50
 ) m;
$$;
revoke all on function public.tm_gm_inbox_summary() from public,anon;
grant execute on function public.tm_gm_inbox_summary() to authenticated;
notify pgrst,'reload schema';
commit;
