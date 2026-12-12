import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { PGlite } = createRequire(import.meta.url)("@electric-sql/pglite");
const account = "00000000-0000-4000-8000-000000000001";
const otherAccount = "00000000-0000-4000-8000-000000000002";
const db = new PGlite();

const item = { kind: "produce", product_name: "양파", quantity: 2, unit_price: 1000 };
const replace = items => db.query("select public.replace_shopping_list($1::jsonb)", [JSON.stringify(items)]);
const list = () => db.query("select product_name, quantity, checked from public.shopping_list_items order by id");

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
  `);
  await db.query("insert into auth.users values ($1), ($2)", [account, otherAccount]);
  for (const migration of ["202610240008_shopping_list", "202612130001_replace_shopping_list"]) {
    await db.exec(readFileSync(new URL(`../supabase/migrations/${migration}.sql`, import.meta.url), "utf8"));
  }
  await db.query(`
    insert into public.shopping_list_items (user_id, kind, product_name, unit_price, checked)
    values ($1, 'produce', '기존 품목', 1000, true), ($2, 'packaged', '다른 계정 품목', 2000, true)
  `, [account, otherAccount]);

  await db.exec("set role anon");
  await assert.rejects(replace([item]), { code: "42501" });
  await db.exec("set role authenticated");
  await assert.rejects(replace([item]), { code: "42501" });
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [account]);

  for (const invalid of [{ quantity: 100 }, { unit_price: null }]) {
    await assert.rejects(replace([item, { ...item, ...invalid }]));
    assert.deepEqual((await list()).rows, [{ product_name: "기존 품목", quantity: 1, checked: true }]);
  }
  await assert.rejects(replace([]), { code: "22023" });
  assert.deepEqual((await list()).rows, [{ product_name: "기존 품목", quantity: 1, checked: true }]);

  const next = [item, { ...item, product_name: "감자" }];
  await replace(next);
  await replace(next);
  assert.deepEqual((await list()).rows, [
    { product_name: "양파", quantity: 2, checked: false },
    { product_name: "감자", quantity: 2, checked: false },
  ]);

  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [otherAccount]);
  assert.deepEqual((await list()).rows, [{ product_name: "다른 계정 품목", quantity: 1, checked: true }]);
  console.log("Checklist replacement, rollback, retry and account separation passed.");
} finally {
  await db.close();
}
