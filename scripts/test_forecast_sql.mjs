// Run against a disposable in-memory PostgreSQL instance, never the live database.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { PGlite } = createRequire(import.meta.url)("@electric-sql/pglite");
const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = execFileSync(process.env.PYTHON || "python", ["-B", "-c", `
import json, sys
sys.path.insert(0, "scripts")
from evaluate_packaged import read_snapshot, backtest
rows = read_snapshot()
print(json.dumps(dict(rows=[[r["product_name"], r["inspected_at"], r["average_price"]] for r in rows],
                      predictions=list(backtest(rows, adjusted=True)))))
`], { cwd: root, maxBuffer: 16 * 1024 * 1024 });
const { rows, predictions } = JSON.parse(fixture);
const db = new PGlite();
const apply = file => db.exec(readFileSync(root + "supabase/migrations/" + file + ".sql", "utf8"));
try {
  await db.exec("create role anon; create role authenticated; create role service_role;");
  for (const file of ["202610230001_price_observations", "202610240001_price_forecasting",
    "202610240002_seasonal_forecast", "202610240003_forecast_search_rpc",
    "202612120001_adjusted_seasonal_forecast"]) await apply(file);
  // Intentionally include future history to catch leakage in the database implementation.
  await db.query(`insert into product_price_history(product_name, inspected_at, average_price)
    select r->>0, (r->>1)::date, (r->>2)::int from jsonb_array_elements($1::jsonb) as r`,
    [JSON.stringify(rows)]);
  let matched = 0;
  for (let month = 0; month < 12; month++) {
    const target = "2024-" + String(month + 1).padStart(2, "0") + "-01";
    const expected = predictions.filter(r => r[1] === 2024 * 12 + month);
    await db.query(`insert into price_observations(product_name, inspected_at, price, store_name)
      select product_name, inspected_at, average_price, 'sample' from product_price_history
      where inspected_at >= $1::date - interval '1 month' and inspected_at < $1::date`, [target]);
    await db.query("select generate_seasonal_price_forecasts()");
    const { rows: actual } = await db.query(`select product_name, predicted_price, direction
      from price_forecasts where predicted_for = $1`, [target]);
    const byProduct = new Map(actual.map(r => [r.product_name, r]));
    for (const [name, , price, forecast] of expected) {
      const prediction = byProduct.get(name);
      assert.equal(prediction?.predicted_price, forecast, name + " " + target);
      const delta = (forecast - price) / price;
      assert.equal(prediction.direction, delta > .02 ? "up" : delta < -.02 ? "down" : "stable");
      matched++;
    }
  }
  assert.equal(matched, 1988);
  console.log("2024 Python and SQL predictions match:", matched);
  await db.exec(`
    insert into product_price_history(product_name,inspected_at,average_price)
    select 'fixture', make_date(y,m,1), case m when 11 then 1000 else 1100 end
    from generate_series(2020,2023) y cross join generate_series(11,12) m;
    insert into price_observations(product_name, inspected_at, price, store_name, is_discounted, is_one_plus_one)
    values ('fixture','2026-11-10',2000,'regular',false,false),
           ('fixture','2026-11-10',1,'discount',true,false),
           ('fixture','2026-11-10',1,'event',false,true);
    insert into price_forecasts(product_name,predicted_for,predicted_price,direction,confidence,
      method,observation_count,training_start,training_end,generated_at)
    values ('fixture','2026-12-01',2200,'up','medium','seasonal_median',4,'2020-11-01','2023-12-01','2026-01-01');
  `);
  for (let i = 0; i < 2; i++) await db.query("select generate_seasonal_price_forecasts()");
  assert.equal((await db.query("select count(*)::int as n from price_forecasts where product_name='fixture'")).rows[0].n, 2);
  await db.exec("set role anon");
  const search = await db.query("select * from search_price_forecasts('fixture', 10)");
  const detail = await db.query("select * from get_latest_price_forecast('fixture')");
  assert.equal(search.rows.length, 1);
  assert.equal(search.rows[0].method, "seasonal_damped_v2");
  assert.equal(search.rows[0].predicted_price, 2100);
  assert.equal(detail.rows[0].predicted_price, 2100);
  await assert.rejects(db.query("select generate_seasonal_price_forecasts()"), /permission denied/);
  console.log("Missing months, promotions, reruns, search, detail and permissions passed.");
} finally {
  await db.close();
}
