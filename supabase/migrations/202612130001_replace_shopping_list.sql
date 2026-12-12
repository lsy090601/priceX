create or replace function public.replace_shopping_list(items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  inserted_count integer;
begin
  if owner_id is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'Expected a shopping list array' using errcode = '22023';
  end if;
  if jsonb_array_length(items) = 0 then
    raise exception 'Expected at least one shopping list item' using errcode = '22023';
  end if;

  -- Two simultaneous replacements for the same account must not mix their lists.
  perform pg_advisory_xact_lock(hashtextextended('pricex.shopping_list:' || owner_id::text, 0));

  delete from public.shopping_list_items where user_id = owner_id;

  insert into public.shopping_list_items (
    user_id, kind, product_name, quantity, store_name, unit_price, average_price, unit_label
  )
  select owner_id, item.kind, item.product_name, item.quantity, item.store_name,
         item.unit_price, item.average_price, item.unit_label
  from jsonb_to_recordset(items) as item (
    kind text, product_name text, quantity integer, store_name text,
    unit_price integer, average_price integer, unit_label text
  )
  where item.unit_price is not null;

  get diagnostics inserted_count = row_count;
  if inserted_count <> jsonb_array_length(items) then
    raise exception 'Every shopping list item needs a price' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.replace_shopping_list(jsonb) from public, anon;
grant execute on function public.replace_shopping_list(jsonb) to authenticated;
