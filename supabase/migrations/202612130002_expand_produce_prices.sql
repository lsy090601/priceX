-- Preserve the aT retail table and existing item names used by carts and links.
alter table public.produce_prices
  drop constraint produce_prices_category_check,
  add constraint produce_prices_category_check
    check (category in ('과일류', '채소류', '식량작물', '특용작물', '수산물'));

create or replace function public.search_produce_prices(
  search_query text,
  result_limit integer default 20
)
returns table (
  item_name text,
  variety_name text,
  grade_name text,
  unit text,
  unit_size numeric,
  inspected_at date,
  price integer,
  price_1w_ago integer,
  price_1m_ago integer,
  change_pct_1w numeric,
  price_1d_ago integer,
  price_1y_ago integer
)
language sql stable security definer set search_path = public
as $$
  with named_varieties (source_name, source_variety) as (
    values ('파', '대파'), ('파', '쪽파'), ('호박', '애호박'), ('호박', '쥬키니')
  ), candidates as (
    select p.item_name as display_name, p.*
    from public.produce_prices p
    where p.item_name ilike '%' || trim(search_query) || '%'
    union all
    select v.source_variety as display_name, p.*
    from public.produce_prices p
    join named_varieties v on v.source_name = p.item_name and v.source_variety = p.variety_name
    where v.source_variety ilike '%' || trim(search_query) || '%'
  ), picked as (
    select distinct on (c.display_name) c.*
    from candidates c
    where length(trim(search_query)) >= 1 and c.price > 0 and c.unit_size > 0
    order by c.display_name, c.inspected_at desc, (c.unit = 'kg') desc,
             c.variety_code, c.grade_code desc, c.unit_size, c.id desc
  )
  select p.display_name, p.variety_name, p.grade_name, p.unit, p.unit_size,
         p.inspected_at, p.price, p.price_1w_ago, p.price_1m_ago,
         case when p.price_1w_ago > 0
              then round((p.price - p.price_1w_ago) * 100.0 / p.price_1w_ago, 1) end,
         p.price_1d_ago, p.price_1y_ago
  from picked p
  order by (lower(p.display_name) = lower(trim(search_query))) desc, p.display_name
  limit least(greatest(result_limit, 1), 50);
$$;
