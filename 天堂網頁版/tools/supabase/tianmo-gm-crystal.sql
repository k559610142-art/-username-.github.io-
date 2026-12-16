begin;
do $fix$
declare
  definition text;
  marker constant text := 'select case when ';
begin
  if public.tm_gm_item_stackable('etcitem:39287') is not true then
    definition := pg_get_functiondef('public.tm_gm_item_stackable(text)'::regprocedure);
    if array_length(string_to_array(definition,marker),1) <> 2 then
      raise exception 'Unexpected GM item function';
    end if;
    execute replace(definition,marker,marker||'p_item = ''etcitem:39287'' then true when ');
  end if;
end $fix$;
do $check$
begin
  if public.tm_gm_item_stackable('etcitem:39287') is not true
     or public.tm_gm_item_stackable('etcitem:40011') is not true
     or public.tm_gm_item_stackable('etcitem:999999999') is not null then
    raise exception 'GM item check failed';
  end if;
end $check$;
commit;
select public.tm_gm_item_stackable('etcitem:39287') as crystal_stackable;
