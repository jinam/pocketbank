import pg from "pg";
import { getConnectionString } from "@netlify/database";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { settle, monthStart, pragueDay } from "./money.js";

const connectionString = process.env.NETLIFY_DB_URL
  ? getConnectionString()
  : process.env.DATABASE_URL;
export const pool = new pg.Pool(
  connectionString
    ? {
        connectionString,
        max: 3,
        idleTimeoutMillis: 1000,
      }
    : { host: "/tmp", database: "pocketbank_demo" },
);
const random = () => randomBytes(32).toString("hex");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const derive = (pw, salt) =>
  promisify(scrypt)(pw, salt, 64, { N: 131072, maxmem: 160 * 1024 * 1024 });
export async function hash(pw) {
  check(
    typeof pw === "string" && pw.length >= 10 && pw.length <= 128,
    "Heslo musí mít 10 až 128 znaků.",
  );
  const salt = random();
  return salt + ":" + (await derive(pw, salt)).toString("hex");
}
function check(ok, error = "Zkontrolujte zadané údaje.", status = 400) {
  if (!ok) throw Object.assign(Error(error), { status });
}
function field(s, max = 40, min = 1) {
  check(
    typeof s === "string" && s.trim().length >= min && s.trim().length <= max,
  );
  return s.trim();
}
function number(n, max = 1000000000, min = 0) {
  check(Number.isSafeInteger(n) && n >= min && n <= max);
  return n;
}
export async function transaction(fn) {
  const db = await pool.connect();
  try {
    await db.query("begin");
    // Serialize the single family's calendar, membership and ledger updates.
    await db.query("select pg_advisory_xact_lock(716205)");
    const result = await fn(
      async (sql, args) => (await db.query(sql, args)).rows,
    );
    await db.query("commit");
    return result;
  } catch (e) {
    await db.query("rollback");
    throw e;
  } finally {
    db.release();
  }
}
export async function sync(q, day = pragueDay()) {
  for (const c of await q(
    "select id,allowance,rate,cursor from members where not parent and cursor <= $1",
    [day],
  )) {
    const [{ total }] = await q(
      "select coalesce(sum(amount),0) total from entries where child=$1",
      [c.id],
    );
    const { rows, cursor } = settle(c, day, Number(total));
    for (const r of rows)
      await q(
        "insert into entries(child,day,kind,amount,note) values($1,$2,$3,$4,$5)",
        [c.id, r.day, r.kind, r.amount, r.note],
      );
    if (cursor !== c.cursor)
      await q("update members set cursor=$1 where id=$2", [cursor, c.id]);
  }
}
export async function scheduled() {
  if (!connectionString && process.env.NETLIFY)
    throw Error("Missing DATABASE_URL");
  await transaction(async (q) => {
    await sync(q);
    await q("delete from sessions where expires<=now()");
    await q("delete from attempts where until_at<=now()");
  });
}
async function login(b, ip) {
  const username = field(b.username).toLowerCase();
  check(typeof b.password === "string" && b.password.length <= 128);
  const source = digest(ip);
  const allowed = await transaction(async (q) => {
    const initialHash = process.env.POCKETBANK_PARENT_HASH;
    if (
      username === "rodic" &&
      /^[a-f0-9]{64}:[a-f0-9]{128}$/.test(initialHash)
    ) {
      await q(
        "insert into members(name,username,password,parent,cursor) select 'Rodič','rodic',$1,true,$2 where not exists (select 1 from members where parent) on conflict do nothing",
        [initialHash, pragueDay()],
      );
    }
    await q("delete from attempts where until_at<=now()");
    const [r] = await q(
      "insert into attempts values($1,1,now()+interval '10 minutes') on conflict(source) do update set count=attempts.count+1 returning count",
      [source],
    );
    return r.count <= 12;
  });
  check(allowed, "Příliš mnoho pokusů. Zkuste to za 10 minut.", 429);
  const {
    rows: [user],
  } = await pool.query("select * from members where username=$1", [username]);
  const [salt, key] = user?.password.split(":") ?? [random(), null];
  const actual = await derive(b.password, salt);
  check(
    key && timingSafeEqual(actual, Buffer.from(key, "hex")),
    "Nesprávné jméno nebo heslo.",
    403,
  );
  const token = random();
  await transaction(async (q) => {
    const rows = await q(
      "insert into sessions select $1,id,now()+interval '7 days' from members where id=$2 and password=$3 returning member",
      [digest(token), user.id, user.password],
    );
    check(rows.length);
    await q("delete from attempts where source=$1", [source]);
  });
  return token;
}
async function action(q, b, token) {
  const [me] = await q(
    "select id,name,parent,username from members join sessions on member=id where token=$1 and expires>now()",
    [digest(token)],
  );
  check(me, "Přihlaste se prosím.", 401);
  const day = pragueDay();
  await sync(q, day);
  const id = b.id;
  if (b.action !== "state") {
    check(
      me.parent || (b.action === "goal" && me.id === id),
      "Chybí oprávnění.",
      403,
    );
    if (b.action !== "add")
      check(
        (
          await q("select id from members where not parent and id=$1", [
            number(id),
          ])
        ).length,
      );
    switch (b.action) {
      case "add": {
        const username = field(b.username, 32, 3).toLowerCase();
        check(
          /^[a-z0-9._-]+$/.test(username),
          "Použijte písmena bez diakritiky, číslice, tečku, pomlčku nebo podtržítko.",
        );
        const start = b.now ? monthStart(day) : monthStart(day, 1);
        await q(
          "insert into members(name,username,password,allowance,rate,cursor) values($1,$2,$3,$4,$5,$6)",
          [
            field(b.name),
            username,
            await hash(b.password),
            number(b.allowance),
            number(b.rate, 10000),
            start,
          ],
        );
        await sync(q, day);
        break;
      }
      case "edit":
        await q("update members set name=$1,allowance=$2,rate=$3 where id=$4", [
          field(b.name),
          number(b.allowance),
          number(b.rate, 10000),
          id,
        ]);
        if (b.password) {
          await q("update members set password=$1 where id=$2", [
            await hash(b.password),
            id,
          ]);
          await q("delete from sessions where member=$1", [id]);
        }
        break;
      case "goal":
        if (b.goal === "" && b.target === 0) {
          await q("update members set goal='',target=0 where id=$1", [id]);
          break;
        }
        await q("update members set goal=$1,target=$2 where id=$3", [
          field(b.goal),
          number(b.target, 1000000000, 1),
          id,
        ]);
        break;
      case "deposit":
      case "withdraw": {
        const amount =
          number(b.amount, 1000000000, 1) * (b.action === "withdraw" ? -1 : 1);
        check(
          typeof b.request === "string" && /^[a-f0-9-]{36}$/i.test(b.request),
        );
        if (
          (await q("select id from entries where request=$1", [b.request]))
            .length
        )
          break;
        const [{ total }] = await q(
          "select coalesce(sum(amount),0) total from entries where child=$1",
          [id],
        );
        check(Number(total) + amount >= 0, "Na účtu není dost peněz.");
        await q(
          "insert into entries(child,day,kind,amount,note,request) values($1,$2,$3,$4,$5,$6)",
          [id, day, b.action, amount, field(b.note, 100, 0), b.request],
        );
        break;
      }
      default:
        check(false);
    }
  }
  const children = await q(
    "select id,name,username,allowance,rate,goal,target from members where not parent and ($1 or id=$2) order by id",
    [me.parent, me.id],
  );
  for (const c of children) {
    c.entries = await q(
      "select day,amount::float8,kind,note from entries where child=$1 order by day desc,id desc",
      [c.id],
    );
    c.balance = c.entries.reduce((s, r) => s + r.amount, 0);
  }
  return { me, children, day };
}
export async function api(req, ip, local = false) {
  const headers = { "Cache-Control": "no-store" };
  const cookie = (t) =>
    (headers["Set-Cookie"] =
      "pb=" +
      t +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      (t ? 604800 : 0) +
      (local ? "" : "; Secure"));
  try {
    check(local || connectionString, "Chybí připojení k databázi.", 503);
    check(
      req.method === "POST" &&
        req.headers.get("content-type") === "application/json" &&
        req.headers.get("x-pocketbank") === "1",
    );
    const raw = await req.text();
    check(raw.length < 4096);
    const b = JSON.parse(raw);
    let token =
      req.headers.get("cookie")?.match(/(?:^|; *)pb=([a-f0-9]{64})/)?.[1] || "";
    if (b.action === "logout") {
      await pool.query("delete from sessions where token=$1", [digest(token)]);
      cookie("");
      return Response.json({}, { headers });
    }
    if (b.action === "login") {
      token = await login(b, ip);
      cookie(token);
      b.action = "state";
    }
    const data = await transaction((q) => action(q, b, token));
    return Response.json(data, { headers });
  } catch (e) {
    if (e.code === "23505")
      return Response.json(
        { error: "Přihlašovací jméno už existuje." },
        { status: 409, headers },
      );
    if (!e.status) console.error(e.code || e.name);
    return Response.json(
      { error: e.status ? e.message : "Operaci se nepodařilo dokončit." },
      { status: e.status || 500, headers },
    );
  }
}
