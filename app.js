// Russian Rider Online site: live data from the game server's read-only API (online/server/webapi.py).
// API = the server's https address; for a local check open the page with ?api=http://127.0.0.1:17790
// ?api= only for a page opened on this PC: on the real site a link with ?api= would send the login form elsewhere
const LOCAL = ["127.0.0.1", "localhost"].includes(location.hostname);
const API = (LOCAL && new URLSearchParams(location.search).get("api")) || "https://biggames.duckdns.org";   // the game server (webapi.py on 443)

const MODES = { free: "Свободная езда", speed: "Скорость", survival: "Выживание", drift: "Дрифт", crown: "Корона",
  bomb: "Бомба", chase: "Погоня", derby: "Дерби", football: "Футбол", trials: "Испытания" };
const BOARDS = [
  ["money_earned", "Заработок", v => fmt(v) + " ₽"],
  ["m:money_earned", "За месяц", v => fmt(v) + " ₽"],
  ["rating", "Рейтинг", v => fmt(v)],
  ["top_speed", "Скорость", v => fmt(v) + " км/ч"],
  ["drift_best", "Дрифт", v => fmt(v)],
  ["distance_km", "Пробег", v => fmt(v) + " км"],
];

const fmt = v => Math.round(v).toLocaleString("ru-RU");
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const get = path => fetch(API + path, { cache: "no-store" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const word = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };

document.getElementById("download").href = API + "/download/launcher";

async function loadStatus() {
  const live = document.getElementById("live"), rooms = document.getElementById("rooms");
  try {
    const s = await get("/api/status");
    live.className = "live on";
    live.lastChild.textContent = `Сервер онлайн · в игре ${s.online} ${word(s.online, "игрок", "игрока", "игроков")}`;
    rooms.replaceChildren();
    if (!s.rooms.length) rooms.append(el("p", "muted", "Открытых комнат сейчас нет — создай свою в игре."));
    for (const r of s.rooms) {
      const row = el("div", "room");
      row.append(el("b", null, r.name), el("span", "mode", MODES[r.mode] || r.mode), el("span", "n", `${r.players}/${r.max}`));
      rooms.append(row);
    }
  } catch (e) {
    live.className = "live";
    live.lastChild.textContent = "Сервер сейчас недоступен";
    rooms.replaceChildren(el("p", "muted", "Не удалось получить список комнат."));
  }
}

async function loadTop(board) {
  const list = document.getElementById("top");
  const [, , show] = BOARDS.find(b => b[0] === board);
  for (const b of document.querySelectorAll("#tabs button")) b.setAttribute("aria-selected", b.dataset.board === board);
  try {
    const t = await get("/api/top?board=" + encodeURIComponent(board));
    list.replaceChildren();
    if (!t.rows.length) list.append(el("li", "muted", "Пока никого — стань первым."));
    for (const r of t.rows) {
      const li = el("li");
      li.append(el("span", "pl", r.place), el("span", null, r.nick), el("span", "v", show(r.value)));
      list.append(li);
    }
  } catch (e) {
    list.replaceChildren(el("li", "muted", "Рейтинг сейчас недоступен."));
  }
}

async function loadNews() {
  const list = document.getElementById("news");
  try {
    const n = await get("/api/news");
    list.replaceChildren();
    for (const x of n.news.slice(0, 8)) {
      const li = el("li");
      li.append(el("span", "d", x.date.replace("/", ".")), el("span", null, x.title));
      list.append(li);
    }
    if (!n.news.length) list.append(el("li", "muted", "Новостей пока нет."));
  } catch (e) {
    list.replaceChildren(el("li", "muted", "Новости сейчас недоступны."));
  }
}

const tabs = document.getElementById("tabs");
for (const [key, name] of BOARDS) {
  const b = el("button", null, name);
  b.type = "button"; b.dataset.board = key; b.setAttribute("role", "tab");
  b.onclick = () => loadTop(key);
  tabs.append(b);
}
loadStatus(); loadTop(BOARDS[0][0]); loadNews();
setInterval(loadStatus, 30000);

// ---- accounts: the game's login + password; the site keeps only its own session token (localStorage)
const ERR = { bad_login_name: "Логин: 3–20 латинских букв, цифр или _", bad_password: "Пароль: от 6 до 64 символов",
  bad_nick: "Ник: от 2 до 24 символов", login_taken: "Этот логин уже занят", nick_taken: "Этот ник уже занят",
  need_agree: "Прими правила игры, чтобы зарегистрироваться", too_many_accounts: "С этого адреса сегодня уже создано много аккаунтов",
  too_many: "Слишком много попыток: подожди 10 минут", bad_login: "Неверный логин или пароль", mismatch: "Пароли не совпадают" };
const store = { get: () => { try { return localStorage.getItem("rro_token"); } catch (e) { return null; } },
  set: t => { try { t ? localStorage.setItem("rro_token", t) : localStorage.removeItem("rro_token"); } catch (e) {} } };
const authDlg = document.getElementById("auth"), form = document.getElementById("auth-form"), rulesDlg = document.getElementById("rules");
const errBox = document.getElementById("auth-err"), goBtn = document.getElementById("auth-go");
let mode = "login";

function setMode(m) {
  mode = m;
  form.classList.toggle("signin", m === "login");
  for (const b of form.querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", b.dataset.tab === m);
  goBtn.textContent = m === "login" ? "Войти" : "Зарегистрироваться";
  form.password.autocomplete = m === "login" ? "current-password" : "new-password";
  errBox.textContent = "";
}
for (const b of form.querySelectorAll("[data-tab]")) b.onclick = () => setMode(b.dataset.tab);
document.getElementById("auth-close").onclick = () => authDlg.close();
document.getElementById("rules-btn").onclick = () => rulesDlg.showModal();
document.getElementById("rules-close").onclick = () => rulesDlg.close();
document.getElementById("rules-ok").onclick = () => { form.agree.checked = true; errBox.textContent = ""; rulesDlg.close(); };
document.getElementById("acc-btn").onclick = () => {
  if (store.get()) document.getElementById("account").scrollIntoView({ behavior: "smooth" });
  else { setMode("login"); authDlg.showModal(); }
};

form.onsubmit = async ev => {
  ev.preventDefault();
  const f = form;
  if (mode === "register" && f.password.value !== f.password2.value) { errBox.textContent = ERR.mismatch; return; }
  if (mode === "register" && !f.agree.checked) { errBox.textContent = ERR.need_agree; return; }
  const body = mode === "login" ? { login: f.login.value.trim(), password: f.password.value }
    : { login: f.login.value.trim(), nick: f.nick.value.trim(), password: f.password.value, agree: true };
  goBtn.disabled = true; errBox.textContent = "";
  try {
    const r = await fetch(API + "/api/" + mode, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) { errBox.textContent = ERR[d.error] || "Не получилось: " + d.error; return; }
    store.set(d.token);
    f.reset();
    authDlg.close();
    await loadMe();
    document.getElementById("account").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    errBox.textContent = "Нет связи с сервером: попробуй позже";
  } finally { goBtn.disabled = false; }
};

async function loadMe() {
  const box = document.getElementById("account"), btn = document.getElementById("acc-btn"), tok = store.get();
  if (!tok) { box.hidden = true; btn.textContent = "Войти"; clearInterval(adminTimer); document.getElementById("admin").hidden = true; return; }
  try {
    const r = await fetch(API + "/api/me", { headers: { Authorization: "Bearer " + tok }, cache: "no-store" });
    if (r.status === 401) { store.set(null); box.hidden = true; btn.textContent = "Войти"; return; }
    if (!r.ok) throw new Error(r.status);
    const me = await r.json();
    btn.textContent = me.nick;
    document.getElementById("me-nick").textContent = me.nick;
    const tags = document.getElementById("me-tags");
    tags.replaceChildren();
    if (me.beta_since) tags.append(el("span", "badge gold", "Бета-тестер"));
    tags.append(el("span", me.online ? "badge" : "badge dim", me.online ? "В игре" : "Не в игре"));
    const stats = document.getElementById("me-stats");
    stats.replaceChildren();
    const add = (name, value, cls) => { const d = el("div"); d.append(el("dt", null, name), el("dd", cls, value)); stats.append(d); };
    add("Деньги", fmt(me.money) + " ₽", "money");
    add("Ключи", fmt(me.keys));
    add("Рейтинг", fmt(me.rating));
    add("Машин", fmt(Math.max(1, me.cars)));   // the starter car reaches the profile at the first game login
    add("Пробег", fmt(me.distance_km) + " км");
    add("В игре", me.play_h.toLocaleString("ru-RU") + " ч");
    add("Макс. скорость", fmt(me.top_speed) + " км/ч");
    add("Место по заработку", me.money_place ? "#" + me.money_place : "—");
    const since = me.since ? new Date(me.since).toLocaleDateString("ru-RU") : "";
    document.getElementById("me-login").textContent = (me.login ? "Логин " + me.login : "") + (since ? " · с " + since : "");
    box.hidden = false;
    clearInterval(adminTimer);
    if (me.admin) { loadAdmin(); adminTimer = setInterval(loadAdmin, 30000); }
    else document.getElementById("admin").hidden = true;
  } catch (e) { box.hidden = true; }
}
document.getElementById("logout").onclick = async () => {
  const tok = store.get();
  store.set(null);
  loadMe();
  try { await fetch(API + "/api/logout", { method: "POST", headers: { Authorization: "Bearer " + tok } }); } catch (e) {}
};
setMode("login");
loadMe();

// ---- admin dashboard (shown when /api/me says admin; the server checks every /api/admin call itself)
const SVG = "http://www.w3.org/2000/svg";
const sv = (tag, attrs, parent) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
const dd = d => d.slice(8, 10) + "." + d.slice(5, 7);
const hhmm = ts => new Date(ts * 1000).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
const niceMax = v => { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
var adminTimer = null;   // var: loadMe() above runs before this line

function tipAt(box, x, y, text) {
  let t = box.querySelector(".tip");
  if (!t) { t = el("div", "tip"); box.append(t); }
  t.textContent = text; t.hidden = false;
  const bw = box.clientWidth, tw = t.offsetWidth;
  t.style.left = Math.min(Math.max(4, x + 12), bw - tw - 4) + "px"; t.style.top = Math.max(4, y - 36) + "px";
}
const tipOff = box => { const t = box.querySelector(".tip"); if (t) t.hidden = true; };

function lineChart(box, samples) {
  box.replaceChildren();
  const W = 900, H = 230, L = 34, R = 92, T = 10, B = 24, now = Date.now() / 1000, t0 = now - 86400;
  const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Онлайн за 24 часа" }, null);
  box.append(svg);
  const max = niceMax(Math.max(1, ...samples.map(s => Math.max(s.online, s.launcher))));
  const X = ts => L + (ts - t0) / 86400 * (W - L - R), Y = v => H - B - v / max * (H - T - B);
  for (let i = 0; i <= 4; i++) {
    const v = max * i / 4, y = Y(v);
    sv("line", { x1: L, x2: W - R, y1: y, y2: y, class: "grid" }, svg);
    sv("text", { x: L - 6, y: y + 4, "text-anchor": "end" }, svg).textContent = fmt(v);
  }
  for (let h = 0; h <= 24; h += 6) sv("text", { x: X(t0 + h * 3600), y: H - 6, "text-anchor": "middle" }, svg).textContent = h === 24 ? "сейчас" : hhmm(t0 + h * 3600);
  if (!samples.length) { sv("text", { x: (W - R + L) / 2, y: H / 2, "text-anchor": "middle" }, svg).textContent = "Данные копятся: точка каждые 5 минут"; return; }
  const series = [["online", "var(--s1)", "", "В игре"], ["launcher", "var(--s2)", "6 4", "Лаунчер"]];
  for (const [k, c, dash, label] of series) {
    const d = samples.map((s, i) => (i ? "L" : "M") + X(s.ts).toFixed(1) + " " + Y(s[k]).toFixed(1)).join(" ");
    sv("path", { d, fill: "none", stroke: c, "stroke-width": 2, "stroke-dasharray": dash, "stroke-linejoin": "round" }, svg);
    const last = samples[samples.length - 1];
    sv("text", { x: X(last.ts) + 8, y: Y(last[k]) + 4 + (k === "launcher" && Math.abs(Y(last.launcher) - Y(last.online)) < 14 ? 14 : 0) }, svg).textContent = `${label} ${last[k]}`;
  }
  const cross = sv("line", { y1: T, y2: H - B, stroke: "rgba(243,239,230,.35)", visibility: "hidden" }, svg);
  const hit = sv("rect", { x: L, y: T, width: W - L - R, height: H - T - B, class: "hit" }, svg);
  hit.addEventListener("mousemove", ev => {
    const r = svg.getBoundingClientRect(), vx = (ev.clientX - r.left) / r.width * W;
    const s = samples.reduce((a, b) => Math.abs(X(b.ts) - vx) < Math.abs(X(a.ts) - vx) ? b : a);
    cross.setAttribute("x1", X(s.ts)); cross.setAttribute("x2", X(s.ts)); cross.setAttribute("visibility", "visible");
    tipAt(box, ev.clientX - box.getBoundingClientRect().left, ev.clientY - box.getBoundingClientRect().top,
      `${hhmm(s.ts)} · в игре ${s.online} · лаунчер ${s.launcher} (из них в игре ${s.playing})`);
  });
  hit.addEventListener("mouseleave", () => { cross.setAttribute("visibility", "hidden"); tipOff(box); });
}

function barChart(days, key, title, unit, agg) {
  // the number in the title: a sum over the days, the max (peaks) or today's value (daily uniques)
  const vals = days.map(d => d[key] || 0);
  const total = agg === "max" ? Math.max(...vals) : agg === "last" ? vals[vals.length - 1] : vals.reduce((a, b) => a + b, 0);
  const box = el("div", "chart"), h4 = el("h4", null, title);
  const tb = el("b", null, (agg === "max" ? "макс. " : agg === "last" ? "сегодня " : "всего ") + (Number.isInteger(total) ? fmt(total) : total.toFixed(1)) + (unit || ""));
  h4.append(tb); box.append(h4);
  const W = 320, H = 110, B = 18, T = 6, n = days.length, bw = (W - 8) / n;
  const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": title }, null);
  box.append(svg);
  const max = niceMax(Math.max(1, ...days.map(d => d[key] || 0)));
  sv("line", { x1: 0, x2: W, y1: H - B, y2: H - B, class: "grid" }, svg);
  days.forEach((d, i) => {
    const v = d[key] || 0, h = v / max * (H - B - T), x = 4 + i * bw;
    if (h > 0) sv("rect", { x: x + 1, y: H - B - h, width: Math.max(1, bw - 2), height: h, rx: 2, class: "bar" }, svg);
    if (i % 3 === n % 3 || i === n - 1) sv("text", { x: x + bw / 2, y: H - 4, "text-anchor": "middle" }, svg).textContent = dd(d.day);
    const hit = sv("rect", { x, y: 0, width: bw, height: H, class: "hit" }, svg);
    hit.addEventListener("mousemove", ev => { const r = box.getBoundingClientRect(); tipAt(box, ev.clientX - r.left, ev.clientY - r.top, `${dd(d.day)}: ${Number.isInteger(v) ? fmt(v) : v}${unit || ""}`); });
    hit.addEventListener("mouseleave", () => tipOff(box));
  });
  return box;
}

const tiles = (box, items) => {
  box.replaceChildren();
  for (const [name, value, hot] of items) { const t = el("dl", hot ? "tile hot" : "tile"); t.append(el("dt", null, name), el("dd", null, value)); box.append(t); }
};
const table = (tbl, head, rows) => {
  tbl.replaceChildren();
  const tr = el("tr"); for (const h of head) tr.append(el("th", null, h)); tbl.append(tr);
  if (!rows.length) { const r = el("tr"), c = el("td", "muted", "пусто"); c.colSpan = head.length; r.append(c); tbl.append(r); }
  for (const row of rows) { const r = el("tr"); for (const v of row) r.append(v instanceof Node ? (() => { const c = el("td"); c.append(v); return c; })() : el("td", null, v)); tbl.append(r); }
};
const when = ms => ms ? new Date(ms).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

async function loadAdmin() {
  const box = document.getElementById("admin"), tok = store.get();
  try {
    const r = await fetch(API + "/api/admin", { headers: { Authorization: "Bearer " + tok }, cache: "no-store" });
    if (!r.ok) { box.hidden = true; return; }
    const a = await r.json(), n = a.now, t = a.totals;
    box.hidden = false;
    document.getElementById("adm-time").textContent = "Данные на " + new Date(n.time * 1000).toLocaleTimeString("ru-RU");
    tiles(document.getElementById("adm-now"), [
      ["В игре", fmt(n.online), true], ["В комнатах", `${fmt(n.in_rooms)} · ${n.rooms} комн.`], ["Лаунчер открыт", fmt(n.launcher_open), true],
      ["Лаунчер + игра", fmt(n.launcher_playing)], ["Процессор", n.cpu + " %"], ["Память", n.ram_mb + " МБ"], ["Работает", n.uptime_h + " ч"]]);
    tiles(document.getElementById("adm-totals"), [
      ["Аккаунтов", fmt(t.accounts), true], ["С логином", fmt(t.with_login)], ["Бета-тестеров", fmt(t.beta_testers)],
      ["Установок лаунчера", fmt(t.launcher_installs), true], ["Скачано с сайта", fmt(t.site_downloads), true], ["Exe лаунчера скачан", fmt(t.launcher_exe_downloads)],
      ["Вылетов", fmt(t.crashes)], ["Жалоб открыто", fmt(t.reports_open)], ["Баны: аккаунт / адрес", `${t.bans} / ${t.ip_bans}`]]);
    lineChart(document.getElementById("adm-online"), a.online_24h);
    const days = a.days, mult = document.getElementById("adm-days");
    mult.replaceChildren(
      barChart(days, "registrations", "Регистрации"), barChart(days, "active", "Игроков за день", "", "last"),
      barChart(days, "peak_online", "Пик онлайна", "", "max"), barChart(days, "launcher_users", "Лаунчер открывали (устр.)", "", "last"),
      barChart(days, "site_downloads", "Скачали с сайта"), barChart(days, "game_downloads", "Установки / обновления игры"),
      barChart(days, "site_visitors", "Посетители сайта"), barChart(days, "play_h", "Наиграно", " ч"),
      barChart(days, "crashes", "Вылеты"));
    table(document.getElementById("adm-daytable"),
      ["День", "Регистр.", "Игроков", "Пик", "Лаунчер", "Пик лаунч.", "Запусков", "Сайт", "Скач. сайт", "Exe лаунч.", "Игра скач.", "Вылеты", "Часы", "Заработано"],
      days.slice().reverse().map(d => [dd(d.day), d.registrations, d.active, d.peak_online, d.launcher_users, d.peak_launcher, d.launcher_starts,
        d.site_visitors, d.site_downloads, d.launcher_exe, d.game_downloads, d.crashes, d.play_h, fmt(d.earned)].map(String)));
    table(document.getElementById("adm-players"), ["Ник", "Регистрация", "Был"], a.recent_players.map(p => {
      const nick = el("span"); if (p.online) nick.append(el("i", "dot")); nick.append(p.nick); return [nick, when(p.reg), p.online ? "в игре" : when(p.last)]; }));
    table(document.getElementById("adm-crashes"), ["Когда", "Тип", "Ошибка"], a.recent_crashes.map(c => [c.when.slice(6, 8) + "." + c.when.slice(4, 6) + " " + c.when.slice(9, 11) + ":" + c.when.slice(11, 13), c.type, c.error]));
    table(document.getElementById("adm-reports"), ["№", "Кто", "На кого", "Причина"], a.reports.map(x => ["" + x.id, x.from, x.on, x.reason + (x.text ? ": " + x.text : "")]));
    table(document.getElementById("adm-versions"), ["Лаунчер", "Сколько"], a.versions.launcher.map(([v, k]) => [v, "" + k]).concat(a.versions.game.map(([v, k]) => ["игра " + v, "" + k])));
  } catch (e) { /* the dashboard stays as it was */ }
}
document.getElementById("adm-refresh").onclick = loadAdmin;
