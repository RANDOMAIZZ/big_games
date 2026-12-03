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
  if (!tok) { box.hidden = true; btn.textContent = "Войти"; return; }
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
