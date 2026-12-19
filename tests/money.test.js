import test from "node:test";
import assert from "node:assert/strict";
import { settle, interest, pragueDay } from "../server/money.js";
const child = { cursor: "2024-01-01", allowance: 60000, rate: 150 };
test("Prague midnight across summer and winter", () => {
  assert.equal(pragueDay(new Date("2024-06-30T22:00Z")), "2024-07-01");
  assert.equal(pragueDay(new Date("2024-12-31T22:59Z")), "2024-12-31");
});
test("round to nearest heller, including half", () => {
  assert.equal(interest(100, 150), 2);
  assert.equal(interest(99, 150), 1);
});
test("leap year, end-of-day withdrawal, subsequent month", () => {
  const c = { ...child, cursor: "2024-02-01" };
  const feb = settle(c, "2024-02-29", 0);
  assert.equal(feb.rows.length, 1);
  const march = settle({ ...c, cursor: feb.cursor }, "2024-03-01", 50000);
  assert.deepEqual(
    march.rows.map((r) => [r.day, r.amount]),
    [
      ["2024-02-29", 750],
      ["2024-03-01", 60000],
    ],
  );
  assert.deepEqual(
    settle({ ...c, cursor: march.cursor }, "2024-03-01", 110750).rows,
    [],
  );
});
test("twelve allowances, twelve interest credits, catch-up over new year", () => {
  const { rows } = settle(child, "2025-01-01", 0);
  assert.equal(rows.length, 25);
  assert.equal(
    rows.slice(0, -1).reduce((s, r) => s + r.amount, 0),
    794211,
  );
});
