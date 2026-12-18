import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema.ts";

test("the owner RLS migration covers every owner-scoped table", () => {
  const migrationsDir = new URL("../drizzle/", import.meta.url);
  const migrations = readdirSync(migrationsDir)
    .filter((file) => /^\d{4}_.+\.sql$/u.test(file) && file >= "0022_")
    .map((file) => readFileSync(new URL(file, migrationsDir), "utf8"))
    .join("\n");

  const declaredTables = Object.values(schema)
    .filter((value) => is(value, PgTable))
    .map((table) => getTableConfig(table))
    .filter(({ columns }) => columns.some((column) => column.name === "owner_id"))
    .map(({ name }) => name)
    .sort();
  const protectedTables = new Set<string>();
  for (const [, tableList] of migrations.matchAll(/FOREACH personal_table IN ARRAY ARRAY\[([^\]]+)\]/gu)) {
    for (const [, name] of tableList.matchAll(/'([a-z_]+)'/gu)) protectedTables.add(name);
  }
  for (const [, name] of migrations.matchAll(/ALTER TABLE public\.([a-z_]+) FORCE ROW LEVEL SECURITY/gu)) {
    if (name !== "profiles") protectedTables.add(name);
  }

  assert.deepEqual([...protectedTables].sort(), declaredTables);
  assert.match(migrations, /ALTER TABLE public\.profiles FORCE ROW LEVEL SECURITY/u);
});
