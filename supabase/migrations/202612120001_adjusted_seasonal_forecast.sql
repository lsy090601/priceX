-- Keep old predictions for comparison. The two app queries pick a single latest version.
create or replace function public.generate_seasonal_price_forecasts()
returns bigint
language sql
security definer
set search_path = public
as $$
  with latest as (
    select date_trunc('month', max(inspected_at))::date as month
    from public.price_observations
  ), retail as (
    select o.product_name, date_trunc('month', o.inspected_at)::date as month,
           round(avg(o.price))::integer as price
    from public.price_observations o cross join latest l
    where o.inspected_at >= l.month - interval '5 months'
      and o.price > 0 and not coalesce(o.is_discounted, false)
      and not coalesce(o.is_one_plus_one, false)
    group by 1, 2
  ), historical as (
    select h.product_name, date_trunc('month', h.inspected_at)::date as month,
           round(avg(h.average_price))::integer as price
    from public.product_price_history h cross join latest l
    where h.inspected_at < l.month
    group by 1, 2
  ), transitions as (
    select a.product_name, a.month, b.month as next_month,
           (b.price - a.price)::numeric / a.price as rate
    from historical a
    join historical b on b.product_name = a.product_name
                     and b.month = a.month + interval '1 month'
    cross join latest l
    where extract(month from a.month) = extract(month from l.month)
  ), seasonal as (
    select product_name, count(*)::integer as n, min(month) as first_month,
           max(next_month) as last_month,
           case when min(rate) > 0 or max(rate) < 0 then
             greatest(-0.20, least(0.20,
               (percentile_cont(0.5) within group (order by rate))::numeric)) / 2
           else 0 end as adjustment
    from transitions group by product_name having count(*) >= 3
  ), recent_months as (
    -- One price per month. Prefer observed store averages over archived statistics.
    select product_name, month, price from retail
    union all
    select h.product_name, h.month, h.price
    from historical h cross join latest l
    where h.month >= l.month - interval '5 months'
      and not exists (select 1 from retail r
                      where r.product_name = h.product_name and r.month = h.month)
  ), recent as (
    select product_name, avg(price) as six_month_avg
    from recent_months group by product_name having count(*) = 6
  ), estimates as (
    select r.product_name, r.month, r.price, s.n, s.first_month, s.last_month,
           greatest(-0.20, least(0.20,
             s.adjustment + coalesce((w.six_month_avg / r.price - 1) / 4, 0))) as rate,
           w.six_month_avg is not null as has_window
    from retail r join latest l on r.month = l.month
    join seasonal s on s.product_name = r.product_name
    left join recent w on w.product_name = r.product_name
  ), rounded as (
    select e.*, greatest(1, round(round(price * (1 + rate), 8)))::integer as predicted
    from estimates e
  ), written as (
    insert into public.price_forecasts (
      product_name, predicted_for, predicted_price, direction, confidence, method,
      observation_count, training_start, training_end, generated_at
    )
    select product_name, (month + interval '1 month')::date, predicted,
           case when predicted > price * 1.02 then 'up'
                when predicted < price * 0.98 then 'down' else 'stable' end,
           case when n >= 4 then 'medium' else 'low' end,
           case when has_window then 'seasonal_blend_v2' else 'seasonal_damped_v2' end,
           n, first_month, last_month, statement_timestamp()
    from rounded
    on conflict (product_name, predicted_for, method) do update set
      predicted_price = excluded.predicted_price, direction = excluded.direction,
      confidence = excluded.confidence, observation_count = excluded.observation_count,
      training_start = excluded.training_start, training_end = excluded.training_end,
      generated_at = excluded.generated_at
    returning 1
  )
  select count(*) from written;
$$;

revoke all on function public.generate_seasonal_price_forecasts() from public;
grant execute on function public.generate_seasonal_price_forecasts() to service_role;

create or replace function public.search_price_forecasts(search_query text, result_limit integer default 20)
returns table (
  product_name text, predicted_for date, predicted_price integer, direction text,
  confidence text, method text, observation_count integer, training_start date, training_end date
)
language sql stable security definer set search_path = public
as $$
  select distinct on (f.product_name)
    f.product_name, f.predicted_for, f.predicted_price, f.direction, f.confidence,
    f.method, f.observation_count, f.training_start, f.training_end
  from public.price_forecasts f
  where length(trim(search_query)) >= 1
    and f.product_name ilike '%' || trim(search_query) || '%'
  order by f.product_name, f.predicted_for desc, f.generated_at desc, f.id desc
  limit least(greatest(result_limit, 1), 50);
$$;

create or replace function public.get_latest_price_forecast(target_product text)
returns table (
  product_name text, predicted_for date, predicted_price integer, direction text,
  confidence text, observation_count integer, training_start date, training_end date,
  generated_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select f.product_name, f.predicted_for, f.predicted_price, f.direction, f.confidence,
         f.observation_count, f.training_start, f.training_end, f.generated_at
  from public.price_forecasts f
  where f.product_name = target_product
  order by f.predicted_for desc, f.generated_at desc, f.id desc
  limit 1;
$$;

revoke all on function public.search_price_forecasts(text, integer) from public;
revoke all on function public.get_latest_price_forecast(text) from public;
grant execute on function public.search_price_forecasts(text, integer) to anon, authenticated, service_role;
grant execute on function public.get_latest_price_forecast(text) to anon, authenticated, service_role;
