import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
test(
  "isolated PostgreSQL family",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const schema = "test_" + randomUUID().replaceAll("-", "");
    const db = new pg.Client({
      connectionString: process.env.TEST_DATABASE_URL,
    });
    await db.connect();
    await db.query("create schema " + schema);
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.searchParams.set("options", "-c search_path=" + schema);
    process.env.DATABASE_URL = url.href;
    const { api, pool, hash, transaction, sync } =
      await import("../server/bank.js");
    t.after(async () => {
      await pool.end();
      await db.query("drop schema " + schema + " cascade");
      await db.end();
    });
    assert.equal(
      (await pool.query("select current_schema() s")).rows[0].s,
      schema,
    );
    await pool.query(
      await readFile(
        "netlify/database/migrations/20261219184000_family.sql",
        "utf8",
      ),
    );
    const password = "test-password";
    process.env.POCKETBANK_PARENT_HASH = await hash(password);
    async function call(action, fields = {}, cookie = "") {
      const r = await api(
        new Request("https://localhost/api", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-pocketbank": "1",
            cookie,
          },
          body: JSON.stringify({ action, ...fields }),
        }),
        "test",
      );
      return {
        status: r.status,
        cookie: r.headers.get("set-cookie")?.split(";")[0],
        ...(await r.json()),
      };
    }
    assert.equal((await call("state")).status, 401);
    const admin = (await call("login", { username: "rodic", password })).cookie;
    for (const name of ["eva", "jan"])
      assert.equal(
        (
          await call(
            "add",
            {
              name,
              username: name,
              password,
              rate: 150,
              allowance: 60000,
              now: true,
            },
            admin,
          )
        ).status,
        200,
      );
    const kid = await call("login", { username: "eva", password });
    assert.equal(kid.children.length, 1);
    const { id } = kid.children[0];
    assert.equal(
      (await call("deposit", { id, amount: 10 }, kid.cookie)).status,
      403,
    );
    assert.equal(
      (await call("goal", { id: id + 1, goal: "ABC", target: 100 }, kid.cookie))
        .status,
      403,
    );
    const clear = { id, goal: "", target: 0 };
    assert.equal(kid.children[0].goal, "");
    const saved = await call(
      "goal",
      { id, goal: "Kolo", target: 500000 },
      admin,
    );
    assert.equal(saved.children[0].goal, "Kolo");
    assert.equal(
      (await call("goal", { ...clear, id: id + 1 }, kid.cookie)).status,
      403,
    );
    assert.equal(
      (await call("goal", { ...clear, target: 100 }, kid.cookie)).status,
      400,
    );
    assert.equal((await call("goal", clear, kid.cookie)).status, 200);
    const after = await call("state", {}, kid.cookie);
    assert.deepEqual(after.children, kid.children);
    const withdraw = () =>
      call(
        "withdraw",
        { id, amount: 40000, request: randomUUID(), note: "" },
        admin,
      );
    assert.deepEqual(
      (await Promise.all([withdraw(), withdraw()])).map((r) => r.status).sort(),
      [200, 400],
    );
    const fields = { id, amount: 1500, note: "", request: randomUUID() };
    await call("deposit", fields, admin);
    assert.equal(
      (await call("deposit", fields, admin)).children[0].balance,
      21500,
    );
    await pool.query("update members set cursor='2024-01-02' where id=$1", [
      id,
    ]);
    await Promise.all(
      [1, 2].map(() => transaction((q) => sync(q, "2024-02-01"))),
    );
    assert.equal(
      (
        await pool.query(
          "select * from entries where child=$1 and day='2024-01-31'",
          [id],
        )
      ).rowCount,
      1,
    );
    await call("logout", {}, kid.cookie);
    assert.equal((await call("state", {}, kid.cookie)).status, 401);
  },
);
