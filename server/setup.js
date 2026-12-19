import { pool, transaction, hash, sync } from "./bank.js";
import { readFile } from "node:fs/promises";
import { monthStart, pragueDay } from "./money.js";
export async function setup(demo = false) {
  if (demo === Boolean(process.env.DATABASE_URL) || process.env.NETLIFY_DB_URL)
    throw Error(
      "Pro ostrý účet nastavte DATABASE_URL. Demo používá pouze místní databázi.",
    );
  await pool.query(
    await readFile(
      new URL(
        "../netlify/database/migrations/20261219184000_family.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await transaction(async (q) => {
    if ((await q("select id from members where parent")).length) return;
    const day = pragueDay();
    const pw = await hash(demo ? "pocket-demo" : process.env.PARENT_PASSWORD);
    await q(
      "insert into members(name,username,password,parent,cursor) values('Rodič','rodic',$1,true,$2)",
      [pw, day],
    );
    if (!demo) return;
    for (const [name, user, allowance, goal, target, days] of [
      ["Eliška", "eliska", 60000, "Horské kolo", 1200000, 11],
      ["Matěj", "matej", 50000, "Herní konzole", 850000, 8],
    ]) {
      const [{ id }] = await q(
        "insert into members(name,username,password,allowance,goal,target,cursor) values($1,$2,$3,$4,$5,$6,$7) returning id",
        [name, user, pw, allowance, goal, target, monthStart(day, -days)],
      );
      for (const [offset, date, amount, note] of [
        [-5, 13, 150000, "Narozeniny"],
        [-3, 20, -38500, "Knížky"],
        [-1, 12, -26000, "Kino"],
        [0, 6, 50000, "Od babičky"],
        [0, 14, -18000, "Zmrzlina"],
      ]) {
        const d =
          monthStart(day, offset).slice(0, 8) + String(date).padStart(2, "0");
        if (d > day) continue;
        await sync(q, d);
        await q(
          "insert into entries(child,day,kind,amount,note) values($1,$2,$3,$4,$5)",
          [id, d, amount > 0 ? "deposit" : "withdraw", amount, note],
        );
      }
    }
    await sync(q, day);
  });
}
if (process.argv[1]?.endsWith("/setup.js")) {
  try {
    await setup();
  } finally {
    await pool.end();
  }
}
