import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { PGlite } = createRequire(import.meta.url)("@electric-sql/pglite");
const db = new PGlite();
const migrations = [
  "202610240004_produce_prices",
  "202610240007_produce_price_history_columns",
  "202612130002_expand_produce_prices",
];
const search = (term, limit = 20) => db.query(
  "select item_name, variety_name, price, unit from public.search_produce_prices($1, $2)",
  [term, limit],
);

try {
  await db.exec("create role anon; create role authenticated; create role service_role;");
  for (const migration of migrations) {
    await db.exec(readFileSync(new URL(`../supabase/migrations/${migration}.sql`, import.meta.url), "utf8"));
  }
  await db.exec(`
    insert into public.produce_prices (
      inspected_at, category, item_code, item_name, variety_code, variety_name,
      grade_code, grade_name, unit, unit_size, price
    ) values
      ('2026-12-01', '채소류', '1', '파', '01', '대파', '01', '상품', 'kg', 1, 4000),
      ('2026-12-02', '채소류', '1', '파', '01', '대파', '01', '상품', 'kg', 1, 0),
      ('2026-12-01', '채소류', '1', '파', '02', '쪽파', '01', '상품', 'kg', 1, 10000),
      ('2026-12-02', '채소류', '1', '파', '02', '쪽파', '01', '상품', 'kg', 1, 11000),
      ('2026-12-01', '채소류', '2', '호박', '01', '애호박', '01', '상품', '개', 1, 1800),
      ('2026-12-01', '특용작물', '3', '새송이버섯', '01', '새송이버섯', '01', '상품', 'g', 100, 1200),
      ('2026-12-01', '식량작물', '4', '현미', '01', '일반', '01', '상품', 'kg', 1, 5000),
      ('2026-12-01', '수산물', '5', '고등어', '01', '국산', '01', '大', '마리', 1, 4000);
    set role anon;
  `);
  for (const [term, name, price, unit] of [
    ["대파", "대파", 4000, "kg"], ["쪽파", "쪽파", 11000, "kg"],
    ["애호박", "애호박", 1800, "개"], ["새송이", "새송이버섯", 1200, "g"],
    ["현미", "현미", 5000, "kg"], ["고등어", "고등어", 4000, "마리"],
  ]) {
    const { rows } = await search(term);
    assert.equal(rows.length, 1, term);
    assert.equal(rows[0].item_name, name, term);
    assert.equal(rows[0].price, price, term);
    assert.equal(rows[0].unit, unit, term);
  }
  assert.equal((await search("파", 1)).rows[0].item_name, "파");
  assert.equal((await search("호박", 1)).rows[0].item_name, "호박");
  assert.deepEqual((await search(" ")).rows, []);
  console.log("Additional categories, specific varieties and legacy search names passed.");
} finally {
  await db.close();
}
