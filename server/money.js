export function pragueDay(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(
    now,
  );
}
export function monthStart(day, delta = 0) {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1))
    .toISOString()
    .slice(0, 10);
}
export function interest(balance, rate) {
  return Number((BigInt(balance) * BigInt(rate) + 5000n) / 10000n);
}
// The cursor points to the next unpaid allowance or unclosed month.
export function settle(child, today, balance) {
  const rows = [];
  let cursor = child.cursor;
  while (cursor <= today) {
    const first = cursor.endsWith("-01");
    const next = monthStart(cursor, 1);
    if (!first && next > today) break;
    const day = first
      ? cursor
      : new Date(Date.parse(next) - 86400000).toISOString().slice(0, 10);
    const amount = first ? child.allowance : interest(balance, child.rate);
    if (amount)
      rows.push({
        day,
        amount,
        kind: first ? "allowance" : "interest",
        note: first ? "" : (child.rate / 100).toLocaleString("cs-CZ") + " %",
      });
    balance += amount;
    if (!Number.isSafeInteger(balance)) throw Error("Balance overflow");
    cursor = first ? cursor.slice(0, 8) + "02" : next;
  }
  return { rows, cursor };
}
