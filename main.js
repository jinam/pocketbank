import "@fontsource-variable/manrope";
import "./style.css";
import {
  createIcons,
  LayoutDashboard,
  History,
  Calculator,
  Settings,
  Plus,
  Minus,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  Coins,
  TrendingUp,
  Target,
  LogOut,
  X,
  ChevronRight,
  Pencil,
  UserPlus,
  Landmark,
  ChartSpline,
} from "lucide";
import { interest, monthStart } from "./server/money.js";

const app = document.querySelector("#app"),
  modal = document.querySelector("dialog");
const icons = () =>
  createIcons({
    icons: {
      LayoutDashboard,
      History,
      Calculator,
      Settings,
      Plus,
      Minus,
      ArrowUpRight,
      ArrowDownLeft,
      Wallet,
      Coins,
      TrendingUp,
      Target,
      LogOut,
      X,
      ChevronRight,
      Pencil,
      UserPlus,
      Landmark,
      ChartSpline,
    },
  });
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (n) => `<i data-lucide="${n}"></i>`;
const btn = (a, t, i, cls = "") =>
  `<button type="button" class="${cls}" data-a="${a}" aria-label="${t}">${icon(i)}<span>${t}</span></button>`;
const logo =
  '<strong class="logo"><img src="/icon.svg" width="36" alt="">PocketBank</strong>';
const kc = (n) =>
  (n / 100).toLocaleString("cs-CZ", {
    minimumFractionDigits: n % 100 ? 2 : 0,
  }) + " Kč";
const pct = (n) => (n / 100).toLocaleString("cs-CZ") + " %";
const date = (d) => new Date(d + "T12:00Z").toLocaleDateString("cs-CZ");
const sum = (rows) => rows.reduce((s, r) => s + r.amount, 0);
const input = (label, name, value = "", type = "text", attrs = "") =>
  `<label>${label}<input required type="${type}" name="${name}" value="${esc(value)}" ${attrs}></label>`;
const money = (label, name, n = 0, min = 0, max = 10000000) =>
  input(
    label,
    name,
    n === null ? "" : n / 100,
    "number",
    `step=".01" min="${min}" max="${max}" inputmode="decimal"`,
  );
let data,
  c,
  page = "home",
  selected,
  filter = "all";
const parent = () => data.me.parent;
const total = () => sum(data.children.map((ch) => ({ amount: ch.balance })));
async function api(action, fields = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-PocketBank": "1" },
    body: JSON.stringify({ ...fields, action }),
  });
  const result = await res.json();
  if (res.status === 401 || action === "logout") {
    login();
    return false;
  }
  if (!res.ok) throw Error(result.error);
  data = result;
  if (action === "add") selected = data.children.at(-1).id;
  c = data.children.find((ch) => ch.id === selected) || data.children[0];
  selected = c?.id;
  render();
  return true;
}
function login(error = "") {
  data = c = selected = null;
  page = "home";
  filter = "all";
  modal.close();
  app.innerHTML = `<main class="login"><section><div>${logo}</div><img class="art" src="/coins.svg" alt=""><h1>Rodinná banka</h1><p>Kapesné, úroky a spořicí cíle na jednom místě.</p></section><form data-action="login"><h2>Přihlášení</h2>${input("Přihlašovací jméno", "username", "", "text", 'autocomplete="username"')}${input("Heslo", "password", "", "password", 'autocomplete="current-password"')}<small role="alert">${esc(error)}</small><button>Přihlásit se</button>${import.meta.env.DEV ? `<p>Ukázková rodina</p><div class="row">${btn("demo", "Rodič", "landmark", "soft")}${btn("kid", "Dítě", "wallet", "soft")}</div>` : ""}</form></main>`;
  icons();
}
function chart() {
  const points = Array.from({ length: 6 }, (_, i) => {
    const start = monthStart(data.day, i - 5);
    return {
      label: new Date(start).toLocaleString("cs-CZ", {
        month: "short",
        timeZone: "UTC",
      }),
      value: sum(c.entries.filter((r) => r.day < monthStart(start, 1))),
    };
  });
  const max = Math.max(...points.map((p) => p.value), 1);
  const path = points
    .map(({ value }, i) => `${i * 80 + 8},${122 - (value / max) * 108}`)
    .join(" ");
  return `<section class="chart"><h2>Vývoj zůstatku</h2><p>Posledních 6 měsíců</p><svg viewBox="0 0 416 132" role="img" aria-label="${points.map((p) => p.label + " " + kc(p.value)).join(", ")}"><defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#6855f9" stop-opacity=".24"/><stop offset="1" stop-color="#6855f9" stop-opacity=".01"/></linearGradient></defs>${[14, 50, 86, 122].map((y) => `<path d="M8 ${y}H408" stroke="#dedfee" stroke-dasharray="4 5"/>`).join("")}<polygon points="8,126 ${path} 408,126" fill="url(#area)"/><polyline points="${path}" fill="none" stroke="#6451ed" stroke-width="4" stroke-linejoin="round"/>${path
    .split(" ")
    .map(
      (p, i) =>
        `<circle cx="${p.split(",")[0]}" cy="${p.split(",")[1]}" r="5" fill="white" stroke="#6451ed" stroke-width="3"><title>${kc(points[i].value)}</title></circle>`,
    )
    .join(
      "",
    )}</svg><div class="between">${points.map((p) => `<span>${p.label}</span>`).join("")}</div></section>`;
}
const kinds = {
  allowance: ["Kapesné", "wallet"],
  interest: ["Úrok", "trending-up"],
  withdraw: ["Výběr", "arrow-up-right"],
  deposit: ["Vklad", "arrow-down-left"],
};
function history(all = false) {
  const rows = all
    ? c.entries.filter((r) => filter === "all" || filter === r.kind)
    : c.entries.slice(0, 5);
  return `<section class="history"><div class="between"><h2>${all ? "Historie pohybů" : "Poslední pohyby"}</h2>${
    all
      ? `<select aria-label="Typ pohybu"><option value="all">Všechny</option>${Object.entries(
          kinds,
        )
          .map(
            ([k, [label]]) =>
              `<option value="${k}" ${filter === k ? "selected" : ""}>${label}</option>`,
          )
          .join("")}</select>`
      : btn("history", "Zobrazit vše", "chevron-right", "link")
  }</div>${rows.map((r) => `<div class="entry"><b class="badge ${r.kind}">${icon(kinds[r.kind][1])}</b><div><strong>${esc(r.kind === "interest" ? "Úrok " + r.note : r.note || kinds[r.kind][0])}</strong><p>${date(r.day)} ${r.note && r.kind !== "interest" ? " · " + kinds[r.kind][0] : ""}</p></div><strong class="${r.amount > 0 ? "green" : ""}">${r.amount > 0 ? "+" : ""}${kc(r.amount)}</strong></div>`).join("") || "<p>Zatím tu nejsou žádné pohyby.</p>"}</section>`;
}
function home() {
  const progress = c.target
    ? Math.min(100, Math.floor((c.balance * 100) / c.target))
    : 0;
  return `<div class="grid"><section class="hero"><img class="art" src="/coins.svg" alt=""><div>Zůstatek na účtu</div><h1>${kc(c.balance)}</h1><div class="row">${parent() ? btn("deposit", "Vklad", "plus") + btn("withdraw", "Výběr", "minus") : btn("calc", "Kalkulačka", "calculator")}</div></section>${chart()}</div>
 <div class="grid lower">${history()}<aside><section><div class="between"><h2>Spořicí cíl</h2>${btn("goal", c.goal ? "Upravit" : "Přidat", c.goal ? "pencil" : "plus", "link")}</div>${c.goal ? `<div class="row goal">${icon("target")}<strong>${esc(c.goal)}</strong><b>${progress} %</b></div><progress max="100" value="${progress}"></progress><p>${progress === 100 ? "Cíl splněn!" : `Zbývá ${kc(c.target - c.balance)}`} z ${kc(c.target)}</p>` : "<p>Cíl je nepovinný. Můžeš si ho nastavit kdykoli.</p>"}</section>
 <section><div class="between"><h2>Pravidla účtu</h2>${parent() ? btn("edit", "Nastavení", "settings", "link") : ""}</div>${[
   ["wallet", "Měsíční kapesné", kc(c.allowance)],
   ["trending-up", "Měsíční úrok", pct(c.rate)],
   [
     "coins",
     "Získané úroky",
     kc(sum(c.entries.filter((r) => r.kind === "interest"))),
   ],
 ]
   .map(
     ([i, label, value]) =>
       `<div class="stat">${icon(i)}${label}<strong>${value}</strong></div>`,
   )
   .join("")}</section></aside></div>`;
}
function calc() {
  return `<section class="calc"><h2>Kalkulačka spoření</h2><p>Výpočet bez dalších výběrů. První úrok se připíše na konci tohoto měsíce.</p>${money("Aktuální zůstatek v Kč", "balance", c.balance)}${money("Kapesné od příštího měsíce v Kč", "allowance", c.allowance)}${money("Měsíční úrok v %", "rate", c.rate, 0, 100)}${input("Počet měsíců", "months", 12, "number", 'min="1" max="120"')}<output></output></section>`;
}
function forecast() {
  const box = document.querySelector(".calc");
  if (!box) return;
  const out = box.querySelector("output");
  const inputs = [...box.querySelectorAll("input")];
  if (inputs.some((el) => !el.validity.valid)) {
    out.textContent = "Zkontrolujte hodnoty.";
    return;
  }
  const [balance, a, r, m] = inputs.map((el) => Math.round(el.value * 100));
  let n = balance;
  for (let i = 0; i < m / 100; i++) {
    if (i) n += a;
    n += interest(n, r);
    if (!Number.isSafeInteger(n)) {
      out.textContent = "Výsledek je příliš vysoký.";
      return;
    }
  }
  out.innerHTML = `Odhadovaný zůstatek<h2>${kc(n)}</h2>Z toho nové úroky ${kc(n - balance - a * (m / 100 - 1))}`;
}
function render() {
  app.innerHTML = `<header><div>${logo}<nav>${
    c
      ? [
          ["home", "Přehled", "layout-dashboard"],
          ["history", "Pohyby", "history"],
          ["calc", "Kalkulačka", "calculator"],
        ]
          .map(([a, t, i]) => btn(a, t, i, page === a ? "active" : ""))
          .join("")
      : ""
  }</nav><div class="row">${esc(data.me.name)}${btn("logout", "Odhlásit", "log-out", "icon")}</div></div></header>
 <main>${parent() ? `<div class="between intro"><h1>Dětské účty</h1><p>Celkem na účtech <strong>${kc(total())}</strong></p></div><div class="row accounts">${data.children.map((ch) => `<button data-a="child" data-id="${ch.id}" class="${c.id === ch.id ? "selected" : ""}"><b>${esc(ch.name[0])}</b>${esc(ch.name)}</button>`).join("")}${btn("add", "Přidat dítě", "user-plus", "soft")}</div>` : `<h1 class="intro">Moje konto</h1>`}
 ${!c ? "<section><h2>Vítejte v PocketBank</h2><p>Začněte přidáním prvního dětského účtu.</p></section>" : page === "home" ? home() : page === "history" ? history(true) : calc()}
 <footer>${import.meta.env.DEV ? "Ukázková rodina · " : ""}Kapesné vždy 1. dne v měsíci · Úrok po skončení posledního dne</footer></main>`;
  icons();
  forecast();
}

function openForm(a) {
  const add = a === "add";
  const title = {
    add: "Přidat dítě",
    edit: "Nastavení účtu",
    goal: "Spořicí cíl",
    deposit: "Vklad",
    withdraw: "Výběr",
  }[a];
  let fields = "";
  if (add || a === "edit") {
    fields =
      input(
        "Jméno dítěte",
        "name",
        add ? "" : c.name,
        "text",
        'maxlength="40"',
      ) +
      (add
        ? input(
            "Přihlašovací jméno",
            "username",
            "",
            "text",
            'minlength="3" maxlength="32"',
          )
        : `<p>Přihlášení jako ${esc(c.username)}</p>`) +
      `<label>${add ? "Heslo" : "Nové heslo (nepovinné)"}<input type="password" name="password" minlength="10" maxlength="128" placeholder="Alespoň 10 znaků" autocomplete="new-password" ${add ? "required" : ""}></label>` +
      money("Měsíční kapesné v Kč", "allowance", add ? 60000 : c.allowance) +
      money("Měsíční úrok v %", "rate", add ? 150 : c.rate, 0, 100) +
      (add
        ? '<label class="row"><input type="checkbox" name="now">Připsat kapesné i za tento měsíc</label>'
        : "<p>Změna platí od příštího připsání.</p>");
  } else if (a === "goal")
    fields =
      input("Na co spoříš?", "goal", c.goal, "text", 'maxlength="40"') +
      money("Cílová částka v Kč", "target", c.target || null, 0.01);
  else
    fields =
      `<p>${esc(c.name)} · ${kc(c.balance)}</p>` +
      money("Částka v Kč", "amount", null, 0.01) +
      `<label>Poznámka<input name="note" maxlength="100"></label><input type="hidden" name="request" value="${crypto.randomUUID()}">`;
  modal.innerHTML = `<form data-action="${a}" data-id="${c?.id}"><div class="between"><h2>${title}</h2>${btn("close", "Zavřít", "x", "icon")}</div>${fields}<small role="alert"></small><button>Uložit</button>${a === "goal" && c.goal ? '<button type="submit" class="soft" value="clearGoal" formnovalidate>Odebrat cíl</button>' : ""}</form>`;
  icons();
  modal.showModal();
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const values = Object.fromEntries(new FormData(form));
  for (const el of form.querySelectorAll("input[type=number]"))
    values[el.name] = Math.round(el.value * 100);
  if (form.dataset.id) values.id = Number(form.dataset.id);
  if (e.submitter?.value === "clearGoal") {
    values.goal = "";
    values.target = 0;
  }
  const buttons = form.querySelectorAll('button:not([type="button"])');
  for (const button of buttons) button.disabled = true;
  try {
    if (await api(form.dataset.action, values)) modal.close();
  } catch (err) {
    form.querySelector("small").textContent = err.message;
  } finally {
    for (const button of buttons) button.disabled = false;
  }
});
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-a]");
  if (!button) return;
  const a = button.dataset.a;
  if (a === "close") return modal.close();
  if (import.meta.env.DEV && ["demo", "kid"].includes(a)) {
    const f = button.form;
    f.elements.username.value = a === "demo" ? "rodic" : "eliska";
    f.elements.password.value = "pocket-demo";
    return f.requestSubmit();
  }
  if (a === "logout") {
    try {
      await api(a);
    } catch {
      alert("Odhlášení se nezdařilo. Zkuste to znovu.");
    }
    return;
  }
  if (a === "child") {
    selected = Number(button.dataset.id);
    c = data.children.find((ch) => ch.id === selected);
    filter = "all";
  } else if (["home", "history", "calc"].includes(a)) {
    page = a;
    filter = "all";
  } else return openForm(a);
  render();
});
app.oninput = forecast;
app.onchange = (e) => {
  if (e.target.tagName === "SELECT") {
    filter = e.target.value;
    render();
  }
};
api("state").catch(() => login("Spojení se serverem se nezdařilo."));
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
