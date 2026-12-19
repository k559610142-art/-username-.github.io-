-- Apply after tianmo-gm.sql. No client table access.
begin;
create table if not exists public.tm_funding (
 singleton boolean primary key default true check(singleton),
 revision integer not null default 0,
 opening bigint not null default 0,
 sponsors jsonb not null default '[]',
 expenses jsonb not null default '[]',
 message text not null default '感謝每一位支持伺服器的冒險者！',
 balance bigint not null default 0,
 changed_at timestamptz, changed_by uuid
);
alter table public.tm_funding enable row level security;
revoke all on public.tm_funding from public, anon, authenticated;
insert into public.tm_funding(singleton) values(true) on conflict do nothing;

create or replace function public.tm_gm_funding() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return (select to_jsonb(f)-'changed_by'-'singleton' from public.tm_funding f);
end $$;

create or replace function public.tm_save_funding(p_revision integer,p_opening bigint,p_sponsors jsonb,p_expenses jsonb,p_message text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.tm_require_gm(); row_item jsonb; total bigint;
begin
 if p_revision is null or p_opening is null or p_opening not between -999999999 and 999999999
 or p_message is null or length(p_message)>300
 or jsonb_typeof(p_sponsors) is distinct from 'array' or jsonb_typeof(p_expenses) is distinct from 'array'
 then raise exception 'TM_FORMAT'; end if;
 if jsonb_array_length(p_sponsors)>500 or jsonb_array_length(p_expenses)>500 then raise exception 'TM_FORMAT'; end if;
 for row_item in select value from jsonb_array_elements(p_sponsors||p_expenses) loop
  if jsonb_typeof(row_item->'name') is distinct from 'string'
   or length(btrim(row_item->>'name')) not between 1 and 80
   or jsonb_typeof(row_item->'amount') is distinct from 'number'
   or (row_item->>'amount') !~ '^[0-9]{1,9}$'
   or (row_item-'name'-'amount') <> '{}'::jsonb
  then raise exception 'TM_FORMAT'; end if;
 end loop;
 total:=p_opening + coalesce((select sum((value->>'amount')::int) from jsonb_array_elements(p_sponsors)),0)
 - coalesce((select sum((value->>'amount')::int) from jsonb_array_elements(p_expenses)),0);
 update public.tm_funding set opening=p_opening,sponsors=p_sponsors,expenses=p_expenses,
 message=p_message,balance=total,revision=revision+1,changed_at=now(),changed_by=actor
 where singleton and revision=p_revision;
 if not found then raise exception 'TM_FUNDING_CONFLICT'; end if;
 return public.tm_gm_funding();
end $$;

create or replace function public.tm_funding_notice() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('sponsors',array(select item->>'name' from jsonb_array_elements(sponsors) item),
 'expenses',expenses,'balance',balance,'message',message,'updatedAt',changed_at)
 from public.tm_funding where revision>0
$$;
revoke all on function public.tm_gm_funding(),public.tm_save_funding(integer,bigint,jsonb,jsonb,text),public.tm_funding_notice() from public,anon,authenticated;
grant execute on function public.tm_gm_funding(),public.tm_save_funding(integer,bigint,jsonb,jsonb,text),public.tm_funding_notice() to authenticated;
notify pgrst,'reload schema';
commit;
