/* 알바노트 화면 — 빌드 없는 한 파일 앱. 서버 = 같은 주소의 PocketBase */
"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const won = n => Math.round(n || 0).toLocaleString("ko-KR") + "원";
const wonS = n => (n = Math.round(n || 0)) >= 1e5 ? (n / 1e4).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "만원" : won(n);   // 좁은 칸용: 2,983,453원 → 298.3만원
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const mondayOf = s => { const d = parse(s), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return ymd(d); };
const DOW = ["월", "화", "수", "목", "금", "토", "일"];
const store = { get(k, d) { try { const v = localStorage.getItem("an." + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem("an." + k, JSON.stringify(v)); } catch { } } };
const S = { auth: store.get("auth", null), stores: [], sid: store.get("sid", ""), members: [], wages: [], shifts: [], swaps: [], week: mondayOf(ymd(new Date())), month: ymd(new Date()).slice(0, 7), cal: ymd(new Date()).slice(0, 7), day: ymd(new Date()) };
const today = () => ymd(new Date());

/* ---- 서버 ---- */
async function api(method, path, body) {
  const h = { "Content-Type": "application/json" }; if (S.auth?.token) h.Authorization = S.auth.token;
  const r = await fetch(path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const x = await r.json().catch(() => ({}));
  if (r.status === 401 && S.auth) { logout(); throw new Error("다시 로그인해 주세요."); }
  if (!r.ok) { const f = x.data && Object.values(x.data)[0]; throw new Error(x.message && x.message !== "Something went wrong while processing your request." ? x.message : f?.message || "요청을 처리하지 못했습니다."); }
  return x;
}
const list = (col, filter, extra = "") => api("GET", `/api/collections/${col}/records?perPage=500&filter=${encodeURIComponent(filter)}${extra}`).then(r => r.items);
const q = v => "'" + String(v).replace(/'/g, "\\'") + "'";
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2400); }
const fail = e => toast(e.message || String(e));

/* ---- 로그인 ---- */
function logout() { S.auth = null; store.set("auth", null); renderAuth(); }
function renderAuth(mode = "login") {
  document.body.innerHTML = `<main class="auth"><form class="card" id="af">
   <div class="logo" style="padding:0"><i>✎</i>알바노트</div>
   <h1>${mode === "login" ? "다시 오셨네요" : "알바노트 시작하기"}</h1>
   <p class="muted" style="margin:0">근무표, 출퇴근, 대타, 급여를 한곳에서.</p>
   <div class="seg"><button type="button" data-m="login" class="${mode === "login" ? "on" : ""}">로그인</button><button type="button" data-m="join" class="${mode === "join" ? "on" : ""}">가입</button></div>
   ${mode === "join" ? `<label class="f">이름<input id="nm" autocomplete="name" required maxlength="20" placeholder="근무표에 보일 이름"></label>` : ""}
   <label class="f">이메일<input id="em" type="email" autocomplete="email" required></label>
   <label class="f">비밀번호<input id="pw" type="password" autocomplete="${mode === "login" ? "current-password" : "new-password"}" required minlength="8" placeholder="8자 이상"></label>
   <p class="err" id="er"></p>
   <button class="btn pri big" type="submit">${mode === "login" ? "로그인" : "가입하고 시작"}</button>
  </form></main><div class="toast" id="toast"></div>`;
  $$(".seg button").forEach(b => b.onclick = () => renderAuth(b.dataset.m));
  $("#af").onsubmit = async e => {
    e.preventDefault(); const em = $("#em").value.trim(), pw = $("#pw").value; $("#er").textContent = "";
    try {
      if (mode === "join") await api("POST", "/api/collections/users/records", { email: em, password: pw, passwordConfirm: pw, name: $("#nm").value.trim() });
      const r = await api("POST", "/api/collections/users/auth-with-password", { identity: em, password: pw });
      S.auth = { token: r.token, user: r.record }; store.set("auth", S.auth); boot();
    } catch (err) { $("#er").textContent = mode === "login" ? "이메일이나 비밀번호가 맞지 않습니다." : err.message; }
  };
}

/* ---- 데이터 ---- */
const cur = () => S.stores.find(s => s.id === S.sid);
const me = () => S.members.find(m => m.user === S.auth.user.id);
const isOwner = () => me()?.role === "owner";
const mem = id => S.members.find(m => m.id === id) || { name: "(나간 직원)", color: "#999" };
const wageOf = m => (S.wages.find(w => w.member === m.id)?.wage) || cur()?.wage || 0;
async function loadStores() {
  const ms = await list("members", `user = ${q(S.auth.user.id)} && active = true`, "&expand=store");
  S.stores = ms.map(m => m.expand?.store).filter(Boolean);
  if (!S.stores.some(s => s.id === S.sid)) S.sid = S.stores[0]?.id || ""; store.set("sid", S.sid);
}
async function loadStore() {
  if (!S.sid) return;
  const cands = [addDays(S.month + "-01", -7), addDays(S.month + "-01", 45), S.week, addDays(S.week, 13), addDays(S.cal + "-01", -7), addDays(S.cal + "-01", 45)].sort();
  const lo = cands[0], hi = cands[cands.length - 1];
  const [members, wages, shifts, swaps] = await Promise.all([
    list("members", `store = ${q(S.sid)}`, "&sort=created"), list("wages", `store = ${q(S.sid)}`),
    list("shifts", `store = ${q(S.sid)} && date >= ${q(addDays(lo, -7))} && date <= ${q(hi)}`, "&sort=date,start"),
    list("swaps", `store = ${q(S.sid)}`, "&sort=-created&expand=shift")]);
  Object.assign(S, { members, wages, shifts, swaps });
}
async function refresh() { try { await loadStore(); render(); syncReminders(); } catch (e) { fail(e); } }

/* ---- 앱 안에서 열렸을 때: 폰 기능 (window.AlbaApp = 안드로이드 앱이 넣어 줌) ---- */
const APP = window.AlbaApp || null;
function syncReminders() {
  if (!APP || !me()) return;
  const now = Date.now(), list = [];
  for (const s of S.shifts.filter(x => x.member === me().id && x.date >= today() && x.status !== "absent" && !x.inAt).slice(0, 10)) {
    const [y, m, d] = s.date.split("-").map(Number), [h, mi] = s.start.split(":").map(Number), start = new Date(y, m - 1, d, h, mi).getTime();
    const eve = new Date(y, m - 1, d - 1, 20, 0).getTime(), store = cur()?.name || "";
    if (eve > now) list.push({ id: s.id + "-eve", at: eve, title: `내일 ${s.start} 근무가 있어요`, body: `${store} · ${s.start}–${s.end}`, hash: "#schedule" });
    if (start - 3600e3 > now) list.push({ id: s.id + "-1h", at: start - 3600e3, title: `1시간 뒤 근무 시작`, body: `${store} · ${s.start}–${s.end} · 도착하면 앱에서 출근을 눌러 주세요`, hash: "#home" });
  }
  try { APP.reminders(JSON.stringify(list.slice(0, 20))); } catch { }
}

/* ---- 실시간: 다른 사람이 바꾸면 바로 다시 그림 ---- */
let es, rtTimer;
function realtime() {
  try { es?.close(); } catch { }
  if (!("EventSource" in window) || !S.auth || store.get("nort", false)) return;   // nort: 화면 캡처용으로 실시간 끔
  es = new EventSource("/api/realtime");
  es.addEventListener("PB_CONNECT", ev => { const id = JSON.parse(ev.data).clientId; api("POST", "/api/realtime", { clientId: id, subscriptions: ["shifts", "swaps", "members", "stores"] }).catch(() => { }); });
  for (const t of ["shifts", "swaps", "members", "stores"]) es.addEventListener(t, () => { clearTimeout(rtTimer); rtTimer = setTimeout(refresh, 400); });
}

/* ---- 급여 ---- */
function payFor(m, month = S.month) {
  const [Y, M] = month.split("-").map(Number);
  /* 사장님이 확인한 근무 = 확인된 시간, 아직 확인 안 된 근무 = 근무표 시간 (알바가 찍은 시간은 확인 전엔 안 씀) */
  const mine = S.shifts.filter(s => s.member === m.id);
  const shifts = mine.map(s => s.confirmed && s.aStart ? { date: s.date, start: s.aStart, end: s.aEnd, breakMin: s.aBreak || 0, absent: false }
    : { date: s.date, start: s.start, end: s.end, breakMin: s.breakMin || 0, absent: s.status === "absent" });
  const r = Pay.calcMonth({ wage: wageOf(m), fiveOrMore: !!cur()?.fiveOrMore, year: Y, month: M, shifts });
  r.pending = mine.filter(s => s.date.slice(0, 7) === month && needsConfirm(s)).length;
  r.confirmedN = mine.filter(s => s.date.slice(0, 7) === month && s.confirmed).length;
  return r;
}
/* 사장님 확인이 필요한 근무: 퇴근을 찍었거나, 지난 근무인데 아직 확인 안 됨 (결근 처리는 제외) */
const needsConfirm = s => !s.confirmed && s.status !== "absent" && (!!s.outAt || s.date < today());
const punchLine = s => s.inAt ? `찍음 ${s.inAt.slice(11, 16)}–${s.outAt ? s.outAt.slice(11, 16) : "(퇴근 안 찍음)"}` : "출퇴근 기록 없음";
const diffMin = (a, b) => { const t = x => +x.slice(0, 2) * 60 + +x.slice(3, 5); let d = t(a) - t(b); if (d > 720) d -= 1440; if (d < -720) d += 1440; return d; };
async function confirmShift(id, mode, extra = {}) { await api("POST", "/api/an/confirm", { shift: id, mode, ...extra }); }
function confirmRow(s) {
  const x = mem(s.member), d = s.date.slice(5).replace("-", "/"), late = s.inAt ? diffMin(s.inAt.slice(11, 16), s.start) : 0, early = s.outAt ? diffMin(s.end, s.outAt.slice(11, 16)) : 0;
  const warn = [late > 5 ? `${late}분 늦게 출근` : "", early > 5 ? `${early}분 일찍 퇴근` : "", s.inAt && !s.outAt ? "퇴근 안 찍음" : "", !s.inAt ? "출퇴근 안 찍음" : ""].filter(Boolean).join(" · ");
  return `<div class="li" style="align-items:flex-start"><span class="av" style="background:${esc(x.color)}">${esc(x.name[0])}</span><div style="flex:1;min-width:0"><b>${esc(x.name)}</b> <span class="faint">${d} (${DOW[(parse(s.date).getDay() + 6) % 7]})</span>
    <div class="faint">예정 ${s.start}–${s.end} · ${punchLine(s)}</div>${warn ? `<div style="margin-top:4px"><span class="pill warn">${warn}</span></div>` : ""}
    <div class="row" style="margin-top:8px">${s.inAt && s.outAt ? `<button class="btn sm ok" data-cf="punch" data-id="${s.id}">찍은 시간으로 확인</button>` : ""}<button class="btn sm" data-cf="plan" data-id="${s.id}">예정 시간으로</button><button class="btn sm" data-cf="edit" data-id="${s.id}">고치기</button>${!s.inAt ? `<button class="btn sm bad" data-cf="absent" data-id="${s.id}">결근</button>` : ""}</div></div></div>`;
}
function bindConfirm(root = document) {
  $$("[data-cf]", root).forEach(b => b.onclick = async () => {
    const s = S.shifts.find(x => x.id === b.dataset.id), mode = b.dataset.cf;
    if (mode === "edit") return editConfirm(s);
    b.disabled = true;
    try {
      if (mode === "absent") await api("PATCH", `/api/collections/shifts/records/${s.id}`, { status: "absent" });
      else await confirmShift(s.id, mode);
      toast(mode === "absent" ? "결근으로 처리했어요." : "확인했어요. 급여에 반영돼요."); refresh();
    } catch (e) { fail(e); b.disabled = false; }
  });
}
function editConfirm(s) {
  const d = $("#dlg"), x = mem(s.member), st = s.aStart || (s.inAt ? s.inAt.slice(11, 16) : s.start), en = s.aEnd || (s.outAt ? s.outAt.slice(11, 16) : s.end);
  d.innerHTML = `<form method="dialog"><h3>${esc(x.name)} · ${s.date.slice(5).replace("-", "/")} 근무 시간 확인</h3><p class="faint" style="margin:0">예정 ${s.start}–${s.end} · ${punchLine(s)}</p>
   <div class="grid3"><label class="f">출근<input id="cs" type="time" value="${st}" required></label><label class="f">퇴근<input id="ce" type="time" value="${en}" required></label><label class="f">휴게(분)<input id="cb" type="number" min="0" max="600" value="${s.aBreak ?? s.breakMin ?? 0}"></label></div>
   <p class="note">확인한 시간이 급여 계산에 쓰여요. 알바가 찍은 기록은 그대로 남아요.</p><div class="grid2"><button class="btn pri" value="ok">이 시간으로 확인</button><button class="btn" value="">닫기</button></div></form>`;
  d.returnValue = ""; d.onclose = async () => { if (d.returnValue !== "ok") return; try { await confirmShift(s.id, "edit", { start: $("#cs").value, end: $("#ce").value, breakMin: +$("#cb").value || 0 }); toast("확인했어요."); refresh(); } catch (e) { fail(e); } };
  if (!d.open) d.showModal();
}

/* ---- 화면 틀 ---- */
const IC = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 7h12l-3-3M17 17H5l3 3"/></svg>',
  won: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7l3 10 3-8 2 0 3 8 3-10M3 11h18"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.8-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10h.1a2 2 0 1 1 0 4z"/></svg>'
};
const ROUTES = { home: "홈", schedule: "근무표", swaps: "대타", pay: "급여", store: "매장 설정" };
const route = () => { const h = (location.hash.slice(1) || "home").split("=")[0]; return ROUTES[h] ? h : "home"; };
function shell() {
  const r = route(), pend = S.swaps.filter(w => isOwner() ? w.status === "accepted" : (w.status === "open" && w.from !== me()?.id)).length;
  const cf = isOwner() ? S.shifts.filter(needsConfirm).length : 0, tabs = ["home", "schedule", "swaps", "pay"].concat(isOwner() ? ["store"] : []);
  const nav = t => `<a class="nav ${r === t ? "on" : ""}" href="#${t}">${IC[{ home: "home", schedule: "cal", swaps: "swap", pay: "won", store: "gear" }[t]]}${ROUTES[t]}${t === "swaps" && pend ? `<span class="cnt">${pend}</span>` : ""}${t === "home" && cf ? `<span class="cnt">${cf}</span>` : ""}</a>`;
  const tab = t => `<a class="tab ${r === t ? "on" : ""}" href="#${t}">${IC[{ home: "home", schedule: "cal", swaps: "swap", pay: "won" }[t]]}${ROUTES[t]}${t === "swaps" && pend ? `<span class="cnt">${pend}</span>` : ""}${t === "home" && cf ? `<span class="cnt">${cf}</span>` : ""}</a>`;
  return `<div class="shell"><aside class="side"><div class="logo"><i>✎</i>알바노트</div>${tabs.map(nav).join("")}<div style="margin-top:auto" class="faint">${esc(S.auth.user.name || S.auth.user.email)}<br><a href="#" id="lo" style="color:var(--faint)">로그아웃</a></div></aside>
   <div class="main"><header class="top"><h1>${ROUTES[r]}</h1>${isOwner() && r !== "store" ? `<a class="btn sm" href="#store" title="매장 설정" style="padding:7px">${IC.gear.replace("<svg", '<svg width="20" height="20"')}</a>` : ""}<button class="storebtn" id="sb" type="button"><span>${esc(cur()?.name || "매장")}</span>▾</button></header><div class="wrap" id="view"></div></div>
   <nav class="tabs">${["home", "schedule", "swaps", "pay"].map(tab).join("")}</nav></div>
   <dialog id="dlg"></dialog><div class="toast" id="toast"></div>`;
}
function render() {
  if (!S.auth) return renderAuth();
  if (!S.sid) return renderOnboard();
  document.body.innerHTML = shell();
  ({ home: vHome, schedule: vSchedule, swaps: vSwaps, pay: vPay, store: vStore })[route()]();
  $("#sb").onclick = storeMenu; const lo = $("#lo"); if (lo) lo.onclick = e => { e.preventDefault(); logout(); };
}
addEventListener("hashchange", () => { if (S.auth && S.sid) render(); });

/* ---- 처음: 매장 만들기 / 합류 ---- */
function renderOnboard(mode) {
  const code = (location.hash.match(/join=([A-Za-z0-9]{6})/) || [])[1] || "";
  mode = mode || (code ? "join" : "pick");
  document.body.innerHTML = `<main class="auth"><div class="card">
   <div class="logo" style="padding:0"><i>✎</i>알바노트</div>
   ${mode === "pick" ? `<h1>${esc(S.auth.user.name || "")}님, 어떻게 쓰실 건가요?</h1>
     <button class="btn big pri" id="m1">사장님·관리자예요 — 매장 만들기</button>
     <button class="btn big" id="m2">알바생이에요 — 초대 코드로 합류</button>
     <a href="#" id="lo" class="faint" style="text-align:center">다른 계정으로 로그인</a>`
    : mode === "create" ? `<h1>매장 만들기</h1><form id="f" style="display:flex;flex-direction:column;gap:12px">
     <label class="f">매장 이름<input id="sn" required maxlength="40" placeholder="예: 행복곱창 강남점"></label>
     <label class="f">기본 시급 (원)<input id="sw" type="number" inputmode="numeric" required min="0" value="${Pay.MIN_WAGE_2026}"></label>
     <label class="switch"><span>상시 직원 5명 이상<br><small class="faint">5명 이상이면 야간·연장 50% 가산을 계산해요</small></span><input id="s5" type="checkbox"></label>
     <p class="err" id="er"></p><button class="btn pri big">만들기</button><button type="button" class="btn" id="bk">뒤로</button></form>`
    : `<h1>초대 코드로 합류</h1><p class="muted" style="margin:0">사장님께 받은 6자리 코드를 넣어 주세요.</p><form id="f" style="display:flex;flex-direction:column;gap:12px">
     <label class="f">초대 코드<input id="cd" required maxlength="6" value="${esc(code)}" style="text-transform:uppercase;letter-spacing:.2em;font-weight:800;font-size:22px;text-align:center"></label>
     <label class="f">근무표에 보일 이름<input id="nm" required maxlength="20" value="${esc(S.auth.user.name || "")}"></label>
     <p class="err" id="er"></p><button class="btn pri big">합류하기</button><button type="button" class="btn" id="bk">뒤로</button></form>`}
  </div></main><div class="toast" id="toast"></div>`;
  if (mode === "pick") { $("#m1").onclick = () => renderOnboard("create"); $("#m2").onclick = () => renderOnboard("join"); $("#lo").onclick = e => { e.preventDefault(); logout(); }; return; }
  $("#bk").onclick = () => S.stores.length ? (history.replaceState(null, "", "#home"), render()) : renderOnboard("pick");
  $("#f").onsubmit = async e => {
    e.preventDefault(); $("#er").textContent = "";
    try {
      const r = mode === "create" ? await api("POST", "/api/an/store", { name: $("#sn").value, wage: +$("#sw").value, fiveOrMore: $("#s5").checked, myName: S.auth.user.name })
        : await api("POST", "/api/an/join", { code: $("#cd").value, name: $("#nm").value });
      S.sid = r.store; store.set("sid", S.sid); history.replaceState(null, "", mode === "create" ? "#store" : "#home");
      await loadStores(); await loadStore(); render(); toast(mode === "create" ? "매장을 만들었어요. 초대 코드를 직원에게 보내 주세요." : "합류했어요!");
    } catch (err) { $("#er").textContent = err.message; }
  };
}
function storeMenu() {
  const d = $("#dlg");
  d.innerHTML = `<form method="dialog"><h3>매장</h3><div class="list">${S.stores.map(s => `<button class="btn" value="${esc(s.id)}" style="justify-content:flex-start">${s.id === S.sid ? "✓ " : ""}${esc(s.name)}</button>`).join("")}</div>
   <button class="btn" value="+add">＋ 매장 만들기 · 합류</button>${APP ? `<button class="btn" value="+test">알림 시험</button>` : ""}<button class="btn" value="+out">로그아웃 <span class="faint">(${esc(S.auth.user.email)})</span></button><button class="btn" value="">닫기</button></form>`;
  d.onclose = async () => { const v = d.returnValue; if (v === "+test") { try { APP.testNotify(); } catch { } return; } if (v === "+out") return logout(); if (v === "+add") renderOnboard("pick"); else if (v && v !== S.sid) { S.sid = v; store.set("sid", v); await refresh(); } };
  d.showModal();
}

/* ---- 홈 ---- */
function vHome() {
  const m = me(), t = today(), mine = S.shifts.filter(s => s.member === m.id && s.date >= t).slice(0, 6), now = mine.find(s => s.date === t);
  const p = payFor(m), next = mine.filter(s => s !== now).slice(0, 4);
  const card = now ? `<div class="card today"><div class="row"><span class="pill" style="background:rgb(255 255 255/.18);color:#fff">오늘 근무</span><span class="faint">${now.date}</span></div>
    <div class="big" style="margin:8px 0 4px">${now.start} – ${now.end}</div><p class="muted" style="margin:0 0 14px">휴게 ${now.breakMin || 0}분${now.inAt ? ` · 출근 ${now.inAt.slice(11)}` : ""}${now.outAt ? ` · 퇴근 ${now.outAt.slice(11)}` : ""}</p>
    ${now.outAt ? `<button class="btn big out" disabled>${now.confirmed ? `사장님 확인 완료 · ${now.aStart}–${now.aEnd}` : "퇴근 완료 · 사장님 확인 대기"}</button>` : now.inAt ? `<button class="btn big out" data-p="out" data-id="${now.id}">퇴근하기</button>` : `<button class="btn big in" data-p="in" data-id="${now.id}">출근하기</button>`}</div>`
    : `<div class="card today"><span class="pill" style="background:rgb(255 255 255/.18);color:#fff">오늘</span><div class="big" style="margin:8px 0 4px">오늘은 쉬는 날</div><p class="muted" style="margin:0">${next[0] ? `다음 근무: ${next[0].date.slice(5).replace("-", "/")} (${DOW[(parse(next[0].date).getDay() + 6) % 7]}) ${next[0].start}` : "잡힌 근무가 없어요"}</p></div>`;
  let ownerPart = "";
  if (isOwner()) {
    const todays = S.shifts.filter(s => s.date === t), pend = S.swaps.filter(w => w.status === "accepted").length;
    const toCf = S.shifts.filter(needsConfirm).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
    ownerPart = (toCf.length ? `<div class="card" id="cfc"><h2>출퇴근 확인 <small>${toCf.length}건 · 확인해야 급여에 반영돼요</small></h2><div class="list">${toCf.slice(0, 8).map(confirmRow).join("")}</div>${toCf.length > 8 ? `<p class="faint">나머지 ${toCf.length - 8}건은 위 건을 확인하면 이어서 보여요</p>` : ""}</div>` : "") +
      `<div class="card"><h2>오늘 출근 현황 <small>${todays.length}명</small></h2>${todays.length ? `<div class="list">${todays.map(s => { const x = mem(s.member); return `<div class="li"><span class="av" style="background:${esc(x.color)}">${esc(x.name[0])}</span><div style="flex:1"><b>${esc(x.name)}</b><div class="faint">${s.start} – ${s.end}</div></div>${s.outAt ? '<span class="pill ok">퇴근</span>' : s.inAt ? '<span class="pill pen">근무 중</span>' : s.start <= new Date().toTimeString().slice(0, 5) ? '<span class="pill bad">미출근</span>' : '<span class="pill">예정</span>'}</div>`; }).join("")}</div>` : `<p class="empty">오늘 잡힌 근무가 없어요</p>`}
     ${pend ? `<a class="btn pri" href="#swaps" style="margin-top:10px">승인 기다리는 대타 ${pend}건</a>` : ""}</div>`;
  }
  const ownerIdle = isOwner() && !mine.length && !p.minutes.work;
  let kpis;
  if (isOwner()) {
    const all = S.members.filter(x => x.active).map(x => payFor(x)), wkEnd = addDays(mondayOf(t), 6);
    const wkH = S.shifts.filter(s => s.date >= mondayOf(t) && s.date <= wkEnd).reduce((a, s) => a + Pay.splitShift(s).work, 0) / 60;
    kpis = `<div class="kpis"><div class="kpi"><small>이번 달 인건비</small><b>${wonS(all.reduce((a, x) => a + x.total, 0))}</b></div><div class="kpi"><small>이번 주 근무</small><b>${Math.round(wkH)}시간</b></div><div class="kpi"><small>직원</small><b>${S.members.filter(x => x.active && x.role === "staff").length}명</b></div></div>`;
  } else kpis = (p.pending ? `<p class="note">사장님 확인 전인 근무 ${p.pending}건은 근무표 시간으로 계산돼 있어요. 확인되면 실제 시간으로 바뀌어요.</p>` : "") + `<div class="kpis"><div class="kpi"><small>이번 달 예상 급여</small><b>${wonS(p.total)}</b></div><div class="kpi"><small>이번 달 근무</small><b>${Math.round(p.minutes.work / 60)}시간</b></div><div class="kpi"><small>주휴수당</small><b>${wonS(p.items.juhyu)}</b></div></div>`;
  $("#view").innerHTML = (ownerIdle ? "" : card) + kpis + ownerPart + (ownerIdle ? "" :
    `<div class="card"><h2>다가오는 내 근무</h2>${next.length ? `<div class="list">${next.map(s => `<div class="li"><span class="dot" style="background:${esc(m.color)}"></span><div style="flex:1"><b>${s.date.slice(5).replace("-", "/")} (${DOW[(parse(s.date).getDay() + 6) % 7]})</b> <span class="muted">${s.start} – ${s.end}</span></div>${S.swaps.some(w => w.shift === s.id && ["open", "accepted"].includes(w.status)) ? '<span class="pill warn">대타 요청 중</span>' : ""}</div>`).join("")}</div>` : `<p class="empty">아직 잡힌 근무가 없어요</p>`}</div>`);
  bindConfirm($("#view"));
  $$("[data-p]").forEach(b => b.onclick = async () => { b.disabled = true; try { await api("POST", "/api/an/punch", { shift: b.dataset.id, action: b.dataset.p }); try { APP?.vibrate(70); } catch { } toast(b.dataset.p === "in" ? "출근했어요. 오늘도 화이팅!" : "퇴근했어요. 수고했어요!"); await refresh(); } catch (e) { fail(e); b.disabled = false; } });
}

/* ---- 근무표 ---- */
/* 근무표 = 한 달 달력 + 고른 날의 근무 + 그 주 근무 시간 */
function vSchedule() {
  const own = isOwner(), my = me(), [Y, M] = S.cal.split("-").map(Number), first = S.cal + "-01", start = mondayOf(first);
  const last = ymd(new Date(Y, M, 0)), end = addDays(mondayOf(last), 6), cells = [];
  for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
  if (S.day.slice(0, 7) !== S.cal) S.day = S.cal === today().slice(0, 7) ? today() : first;
  S.week = mondayOf(S.day);
  const byDay = {}; for (const s of S.shifts) (byDay[s.date] = byDay[s.date] || []).push(s);
  const cell = d => { const list = byDay[d] || [], out = d.slice(0, 7) !== S.cal, mine = list.some(s => s.member === my.id);
    return `<button class="cday ${out ? "out" : ""} ${d === today() ? "now" : ""} ${d === S.day ? "sel" : ""}" data-d="${d}" aria-label="${+d.slice(5, 7)}월 ${+d.slice(8)}일 근무 ${list.length}개"><span class="n">${+d.slice(8)}${mine ? '<i class="me"></i>' : ""}</span>
      <span class="bars">${list.slice(0, 3).map(s => { const x = mem(s.member); return `<span class="bar" style="--c:${esc(x.color)}"><b>${esc(x.name.length > 1 ? x.name.slice(1, 3) : x.name)}</b><em>${s.start.slice(0, 2)}</em></span>`; }).join("")}${list.length > 3 ? `<span class="more">+${list.length - 3}</span>` : ""}</span></button>`; };
  const dl = (byDay[S.day] || []).slice().sort((a, b) => a.start.localeCompare(b.start)), dow = DOW[(parse(S.day).getDay() + 6) % 7];
  $("#view").innerHTML = `<div class="card cal"><div class="row" style="justify-content:space-between;margin-bottom:10px"><div class="weeknav"><button class="btn sm" id="pm" aria-label="지난달">‹</button><b style="min-width:110px">${Y}년 ${M}월</b><button class="btn sm" id="nm" aria-label="다음 달">›</button></div><button class="btn sm" id="td">오늘</button></div>
    <div class="cgrid">${DOW.map((w, i) => `<span class="cw ${i > 4 ? "we" : ""}">${w}</span>`).join("")}${cells.map(cell).join("")}</div></div>
   <div class="card"><h2>${+S.day.slice(5, 7)}월 ${+S.day.slice(8)}일 (${dow}) <small>${dl.length}명 근무</small></h2>
    <div class="dlist">${dl.map(s => { const x = mem(s.member), sw = S.swaps.find(w => w.shift === s.id && ["open", "accepted"].includes(w.status)); return `<button class="shift ${s.member === my.id ? "mine" : ""}" style="--c:${esc(x.color)}" data-s="${s.id}"><b>${esc(x.name)}${s.member === my.id ? " (나)" : ""}</b><span>${s.start}–${s.end} · 휴게 ${s.breakMin || 0}분</span>${sw ? '<span class="tag" style="color:var(--warn)">대타 요청 중</span>' : s.status === "absent" ? '<span class="tag" style="color:var(--bad)">결근</span>' : s.confirmed ? `<span class="tag" style="color:var(--ok)">확인됨 ${s.aStart}–${s.aEnd}</span>` : s.outAt ? '<span class="tag" style="color:var(--warn)">퇴근 · 사장님 확인 대기</span>' : s.inAt ? '<span class="tag" style="color:var(--pen)">근무 중</span>' : ""}</button>`; }).join("") || `<p class="empty">이날은 근무가 없어요</p>`}</div>
    ${own ? `<div class="grid2" style="margin-top:12px"><button class="btn pri" id="ad">＋ 이날 근무 넣기</button><button class="btn" id="cp">지난주 근무 복사</button></div>` : ""}</div>
   <div id="wk"></div>`;
  weekHours($("#wk"));
  const go = n => { const d = new Date(Y, M - 1 + n, 1); S.cal = d.getFullYear() + "-" + pad(d.getMonth() + 1); refresh(); };
  $("#pm").onclick = () => go(-1); $("#nm").onclick = () => go(1); $("#td").onclick = () => { S.cal = today().slice(0, 7); S.day = today(); refresh(); };
  $$("[data-d]").forEach(b => b.onclick = () => { S.day = b.dataset.d; if (S.day.slice(0, 7) !== S.cal) { S.cal = S.day.slice(0, 7); refresh(); } else vSchedule(); });
  $$("[data-s]").forEach(b => b.onclick = () => shiftDialog(S.shifts.find(s => s.id === b.dataset.s)));
  const ad = $("#ad"); if (ad) ad.onclick = () => shiftDialog({ date: S.day }); const cp = $("#cp"); if (cp) cp.onclick = copyLastWeek;
}
function weekHours(el) {
  const own = isOwner(), days = [...Array(7)].map((_, i) => addDays(S.week, i)), wk = S.shifts.filter(s => s.date >= days[0] && s.date <= days[6]);
  const hrs = S.members.filter(m => m.active).map(m => ({ m, h: wk.filter(s => s.member === m.id).reduce((a, s) => a + Pay.splitShift(s).work, 0) / 60 })).filter(x => x.h > 0 || (own && x.m.role === "staff"));
  el.innerHTML = `<div class="card"><h2>${days[0].slice(5).replace("-", "/")}–${days[6].slice(5).replace("-", "/")} 주 근무 시간 <small>주황 선 = 주 15시간 (주휴수당 기준)</small></h2><div class="hours">${hrs.map(({ m, h }) => `<div class="hbar" style="--c:${esc(m.color)}"><span>${esc(m.name)}</span><span class="t"><i style="width:${Math.min(100, h / 40 * 100)}%"></i></span><b>${h.toFixed(1)}h</b></div>`).join("") || '<p class="empty">이 주에는 근무가 없어요</p>'}</div></div>`;
}
function shiftDialog(s) {
  const own = isOwner(), d = $("#dlg"), isNew = !s.id, my = me(), mine = s.member === my.id;
  const sw = s.id && S.swaps.find(w => w.shift === s.id && ["open", "accepted"].includes(w.status));
  if (!own) {
    const x = mem(s.member);
    d.innerHTML = `<form method="dialog"><h3>${esc(x.name)} · ${s.date.slice(5).replace("-", "/")}</h3><p class="money" style="font-size:24px;margin:0">${s.start} – ${s.end}</p><p class="faint" style="margin:0">휴게 ${s.breakMin || 0}분${s.note ? " · " + esc(s.note) : ""}</p>
      ${mine && !sw && s.date >= today() && !s.inAt ? `<label class="f">대타가 필요한 이유 (선택)<input id="rs" maxlength="200" placeholder="예: 가족 행사"></label><button class="btn pri" value="swap">대타 요청하기</button>` : ""}
      ${sw ? `<p class="note">대타 요청 중이에요 (${sw.status === "open" ? "받을 사람 찾는 중" : "사장님 승인 대기"})</p>` : ""}<button class="btn" value="">닫기</button></form>`;
    d.onclose = async () => { if (d.returnValue === "swap") { try { await api("POST", "/api/an/swap", { action: "request", shift: s.id, reason: $("#rs")?.value || "" }); toast("대타 요청을 올렸어요. 동료에게 알림이 가요."); refresh(); } catch (e) { fail(e); } } };
    return d.showModal();
  }
  const opts = S.members.filter(m => m.active).map(m => `<option value="${m.id}" ${m.id === s.member ? "selected" : ""}>${esc(m.name)}${m.role === "owner" ? " (사장님)" : ""}</option>`).join("");
  d.innerHTML = `<form method="dialog" id="sf"><h3>${isNew ? "근무 넣기" : "근무 고치기"}</h3>
   <label class="f">직원<select id="mb">${opts}</select></label>
   <label class="f">날짜<input id="dt" type="date" value="${s.date}" required></label>
   <div class="grid3"><label class="f">출근<input id="st" type="time" value="${s.start || "09:00"}" required></label><label class="f">퇴근<input id="en" type="time" value="${s.end || "18:00"}" required></label><label class="f">휴게(분)<input id="bk" type="number" min="0" max="600" value="${s.breakMin ?? 60}"></label></div>
   <label class="f">메모<input id="nt" maxlength="200" value="${esc(s.note || "")}"></label>
   ${!isNew ? `<label class="switch"><span>결근 처리 <small class="faint">(그 주 주휴수당에서 빠져요)</small></span><input id="ab" type="checkbox" ${s.status === "absent" ? "checked" : ""}></label>` : ""}
   ${!isNew ? `<p class="note">${punchLine(s)}${s.confirmed ? ` · <b>확인됨 ${s.aStart}–${s.aEnd} (휴게 ${s.aBreak || 0}분)</b>` : " · 아직 확인 전 (급여는 근무표 시간)"}</p>${needsConfirm(s) || s.confirmed ? `<div class="row">${s.inAt && s.outAt && !s.confirmed ? `<button type="button" class="btn sm ok" data-cf="punch" data-id="${s.id}">찍은 시간으로 확인</button>` : ""}<button type="button" class="btn sm" data-cf="edit" data-id="${s.id}">${s.confirmed ? "확인 시간 고치기" : "시간 고쳐서 확인"}</button>${s.confirmed ? `<button type="button" class="btn sm" data-undo="${s.id}">확인 취소</button>` : ""}</div>` : ""}` : ""}
   <p class="err" id="er"></p><div class="grid2"><button class="btn pri" value="save">저장</button><button class="btn" value="">닫기</button></div>${!isNew ? `<button class="btn bad" value="del">이 근무 지우기</button>` : ""}</form>`;
  d.onclose = async () => {
    const v = d.returnValue; if (!v) return;
    try {
      if (v === "del") { await api("DELETE", `/api/collections/shifts/records/${s.id}`); toast("근무를 지웠어요."); }
      else {
        const body = { member: $("#mb").value, date: $("#dt").value, start: $("#st").value, end: $("#en").value, breakMin: +$("#bk").value || 0, note: $("#nt").value, status: $("#ab")?.checked ? "absent" : (s.outAt ? "done" : "scheduled") };
        if (isNew) await api("POST", "/api/collections/shifts/records", { ...body, store: S.sid }); else await api("PATCH", `/api/collections/shifts/records/${s.id}`, body);
        toast(isNew ? "근무를 넣었어요." : "저장했어요.");
      }
      refresh();
    } catch (e) { fail(e); }
  };
  bindConfirm(d);
  $$("[data-undo]", d).forEach(b => b.onclick = async () => { try { await confirmShift(s.id, "undo"); d.onclose = null; d.close(); toast("확인을 취소했어요."); refresh(); } catch (e) { fail(e); } });
  $$("[data-cf]", d).forEach(b => { const f = b.onclick; b.onclick = () => { if (b.dataset.cf !== "edit") { d.onclose = null; d.close(); } f(); }; });
  d.showModal();
}
async function copyLastWeek() {
  const from = addDays(S.week, -7), to = addDays(S.week, -1), src = await list("shifts", `store = ${q(S.sid)} && date >= ${q(from)} && date <= ${q(to)}`);
  if (!src.length) return toast("지난주에 복사할 근무가 없어요.");
  const exist = new Set(S.shifts.map(s => s.member + s.date + s.start));
  let n = 0; for (const s of src) { const date = addDays(s.date, 7); if (exist.has(s.member + date + s.start)) continue; await api("POST", "/api/collections/shifts/records", { store: S.sid, member: s.member, date, start: s.start, end: s.end, breakMin: s.breakMin, status: "scheduled" }).then(() => n++).catch(() => { }); }
  toast(`지난주 근무 ${n}개를 복사했어요.`); refresh();
}

/* ---- 대타 ---- */
function vSwaps() {
  const my = me(), own = isOwner(), act = S.swaps.filter(w => ["open", "accepted"].includes(w.status)), done = S.swaps.filter(w => !["open", "accepted"].includes(w.status)).slice(0, 15);
  const st = { open: '<span class="pill warn">받을 사람 찾는 중</span>', accepted: '<span class="pill pen">사장님 승인 대기</span>', approved: '<span class="pill ok">승인됨</span>', rejected: '<span class="pill bad">거절됨</span>', cancelled: '<span class="pill">취소됨</span>' };
  const row = w => { const sh = w.expand?.shift || {}, f = mem(w.from), t = w.to ? mem(w.to) : null; let btn = "";
    if (w.status === "open" && w.from !== my.id) btn = `<button class="btn sm pri" data-a="accept" data-id="${w.id}">제가 할게요</button>`;
    if (w.status === "accepted" && own) btn = `<button class="btn sm ok" data-a="approve" data-id="${w.id}">승인</button><button class="btn sm" data-a="reject" data-id="${w.id}">거절</button>`;
    if (["open", "accepted"].includes(w.status) && (w.from === my.id || own)) btn += `<button class="btn sm" data-a="cancel" data-id="${w.id}">취소</button>`;
    return `<div class="li" style="align-items:flex-start"><span class="av" style="background:${esc(f.color)}">${esc(f.name[0])}</span><div style="flex:1;min-width:0"><b>${esc(f.name)}</b> <span class="muted">→ ${t ? esc(t.name) : "?"}</span><div class="faint">${sh.date ? `${sh.date.slice(5).replace("-", "/")} (${DOW[(parse(sh.date).getDay() + 6) % 7]}) ${sh.start}–${sh.end}` : ""}${w.reason ? " · " + esc(w.reason) : ""}</div><div style="margin-top:6px">${st[w.status]}</div></div><div class="row" style="justify-content:flex-end">${btn}</div></div>`; };
  $("#view").innerHTML = `<div class="card"><h2>진행 중 <small>${act.length}건</small></h2>${act.length ? `<div class="list">${act.map(row).join("")}</div>` : `<p class="empty">진행 중인 대타 요청이 없어요.<br>근무표에서 내 근무를 누르면 대타를 요청할 수 있어요.</p>`}</div>
   ${done.length ? `<div class="card"><h2>지난 요청</h2><div class="list">${done.map(row).join("")}</div></div>` : ""}`;
  $$("[data-a]").forEach(b => b.onclick = async () => { b.disabled = true; try { await api("POST", "/api/an/swap", { action: b.dataset.a, id: b.dataset.id }); toast({ accept: "대타를 받았어요. 사장님 승인 후 근무표가 바뀌어요.", approve: "승인했어요. 근무표가 바뀌었어요.", reject: "거절했어요.", cancel: "취소했어요." }[b.dataset.a]); refresh(); } catch (e) { fail(e); b.disabled = false; } });
}

/* ---- 급여 ---- */
function payDetail(p) {
  const it = p.items;
  return (p.pending ? `<p class="note">사장님 확인 전 근무 ${p.pending}건은 근무표 시간으로 계산했어요 (확인 완료 ${p.confirmedN}건)</p>` : "") + `<table class="t"><tr><td>기본급 <span class="faint">${(p.minutes.work / 60).toFixed(1)}h × ${won(p.wage)}</span></td><td>${won(it.base)}</td></tr>
   <tr><td>주휴수당</td><td>${won(it.juhyu)}</td></tr>
   ${p.fiveOrMore ? `<tr><td>야간 가산 <span class="faint">${(p.minutes.night / 60).toFixed(1)}h × 50%</span></td><td>${won(it.night)}</td></tr><tr><td>연장 가산 <span class="faint">${(p.minutes.overtime / 60).toFixed(1)}h × 50%</span></td><td>${won(it.overtime)}</td></tr>` : ""}
   <tr><td><b>합계 (세전)</b></td><td>${won(p.total)}</td></tr></table>
   <details style="margin-top:8px"><summary class="faint" style="cursor:pointer">주별 주휴수당 근거</summary><table class="t">${p.weeks.map(w => `<tr><td>${w.from.slice(5)} ~ ${w.to.slice(5)} · ${w.hours}h<br><span class="faint">${esc(w.note)}</span></td><td>${won(w.juhyu)}</td></tr>`).join("") || '<tr><td class="faint">이 달에 끝나는 주가 없어요</td><td></td></tr>'}</table></details>
   ${p.warnings.length ? `<p class="note">⚠ ${p.warnings.map(esc).join("<br>⚠ ")}</p>` : ""}`;
}
function vPay() {
  const [Y, M] = S.month.split("-").map(Number), own = isOwner();
  const head = `<div class="row" style="justify-content:space-between"><div class="weeknav"><button class="btn sm" id="pm" aria-label="지난달">‹</button><b>${Y}년 ${M}월</b><button class="btn sm" id="nm" aria-label="다음 달">›</button></div><span class="pill">${esc(Pay.calcMonth({ wage: 1, year: Y, month: M, fiveOrMore: !!cur()?.fiveOrMore }).note)}</span></div>`;
  const foot = `<p class="note">참고용 계산이에요. 출퇴근을 찍은 근무는 실제 시간, 아닌 근무는 근무표 시간으로 계산하고, 아직 안 지난 근무도 포함한 예상 금액이에요. 세금·4대보험은 빠져 있어요.</p>`;
  if (own) {
    const rows = S.members.filter(m => m.active).map(m => ({ m, p: payFor(m) })).filter(r => r.m.role === "staff" || r.p.total > 0), sum = rows.reduce((a, r) => a + r.p.total, 0);
    $("#view").innerHTML = head + `<div class="card"><div class="faint">이번 달 인건비 합계 (예상)</div><div class="money">${won(sum)}</div></div><div class="card">${rows.map(({ m, p }) => `<details class="pay"><summary><span class="av" style="background:${esc(m.color)}">${esc(m.name[0])}</span><div><b>${esc(m.name)}</b><div class="faint">${(p.minutes.work / 60).toFixed(1)}시간 · 시급 ${won(p.wage)}</div></div><b class="m">${won(p.total)}</b></summary><div style="padding-top:10px">${payDetail(p)}</div></details>`).join("")}</div>` + foot;
  } else {
    const p = payFor(me());
    $("#view").innerHTML = head + `<div class="card"><div class="faint">${M}월 예상 급여 (세전)</div><div class="money">${won(p.total)}</div><div style="margin-top:10px">${payDetail(p)}</div></div>` + foot;
  }
  const mv = n => { const d = new Date(Y, M - 1 + n, 1); S.month = d.getFullYear() + "-" + pad(d.getMonth() + 1); refresh(); };
  $("#pm").onclick = () => mv(-1); $("#nm").onclick = () => mv(1);
}

/* ---- 매장 설정 (사장님) ---- */
function vStore() {
  if (!isOwner()) { location.hash = "#home"; return; }
  const s = cur(), link = location.origin + location.pathname + "#join=" + s.code;
  $("#view").innerHTML = `<div class="card"><h2>직원 초대</h2><div class="code">${esc(s.code)}</div><p class="faint" style="margin:10px 0">알바생이 알바노트에 가입한 뒤 이 코드를 넣으면 합류해요.</p><div class="grid2"><button class="btn" id="cc">코드 복사</button><button class="btn pri" id="cl">초대 링크 복사</button></div></div>
   <div class="card"><h2>매장 정보</h2><form id="sf" style="display:flex;flex-direction:column;gap:10px"><label class="f">매장 이름<input id="sn" value="${esc(s.name)}" maxlength="40" required></label><label class="f">기본 시급 (원)<input id="sw" type="number" min="0" value="${s.wage}" required></label>
    <label class="switch"><span>상시 직원 5명 이상<br><small class="faint">켜면 야간(22~06시)·연장(하루 8h·주 40h 초과) 50% 가산</small></span><input id="s5" type="checkbox" ${s.fiveOrMore ? "checked" : ""}></label><button class="btn pri">저장</button></form></div>
   <div class="card"><h2>직원 <small>${S.members.filter(m => m.active).length}명</small></h2><div class="list">${S.members.filter(m => m.active).map(m => { const w = S.wages.find(x => x.member === m.id); return `<div class="li"><span class="av" style="background:${esc(m.color)}">${esc(m.name[0])}</span><div style="flex:1;min-width:0"><b>${esc(m.name)}</b> ${m.role === "owner" ? '<span class="pill pen">사장님</span>' : ""}<div class="faint">시급 ${won(w ? w.wage : s.wage)}${w ? "" : " (기본)"}</div></div><button class="btn sm" data-w="${m.id}">시급</button>${m.role !== "owner" ? `<button class="btn sm bad" data-x="${m.id}">내보내기</button>` : ""}</div>`; }).join("")}</div></div>
   <div class="card"><h2>계정</h2><p class="faint" style="margin:0 0 10px">${esc(S.auth.user.email)}</p><button class="btn" id="lo2">로그아웃</button></div>`;
  const copy = async (t, m) => { try { await navigator.clipboard.writeText(t); toast(m); } catch { prompt("복사해 주세요", t); } };
  $("#cc").onclick = () => copy(s.code, "초대 코드를 복사했어요."); $("#cl").onclick = () => copy(`[알바노트] ${s.name} 근무표 초대\n${link}\n초대 코드: ${s.code}`, "초대 문구를 복사했어요. 카톡에 붙여 넣어 보내 주세요.");
  $("#sf").onsubmit = async e => { e.preventDefault(); try { await api("PATCH", `/api/collections/stores/records/${s.id}`, { name: $("#sn").value, wage: +$("#sw").value, fiveOrMore: $("#s5").checked }); await loadStores(); toast("저장했어요."); refresh(); } catch (err) { fail(err); } };
  $$("[data-w]").forEach(b => b.onclick = async () => {
    const m = mem(b.dataset.w), w = S.wages.find(x => x.member === m.id), v = prompt(`${m.name} 시급 (비우면 기본 시급)`, w ? w.wage : ""); if (v === null) return;
    try { if (!v.trim()) { if (w) await api("DELETE", `/api/collections/wages/records/${w.id}`); } else if (w) await api("PATCH", `/api/collections/wages/records/${w.id}`, { wage: +v }); else await api("POST", "/api/collections/wages/records", { store: S.sid, member: m.id, wage: +v }); toast("시급을 바꿨어요."); refresh(); } catch (err) { fail(err); }
  });
  $$("[data-x]").forEach(b => b.onclick = async () => { const m = mem(b.dataset.x); if (!confirm(`${m.name}님을 매장에서 내보낼까요? 지난 근무 기록은 남아요.`)) return; try { await api("PATCH", `/api/collections/members/records/${m.id}`, { active: false }); toast("내보냈어요."); refresh(); } catch (err) { fail(err); } });
  $("#lo2").onclick = logout;
}

/* ---- 시작 ---- */
async function boot() {
  if (!S.auth) return renderAuth();
  try {
    const r = await api("POST", "/api/collections/users/auth-refresh"); S.auth = { token: r.token, user: r.record }; store.set("auth", S.auth);
    await loadStores();
    const code = (location.hash.match(/join=([A-Za-z0-9]{6})/) || [])[1];
    if (code && !S.stores.some(s => s.code === code)) return renderOnboard("join");
    await loadStore(); render(); realtime(); syncReminders();
  } catch (e) { if (S.auth) { document.body.innerHTML = `<main class="auth"><div class="card"><h1>연결하지 못했어요</h1><p class="muted">${esc(e.message)}</p><button class="btn pri" onclick="location.reload()">다시 시도</button></div></main>`; } }
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => { });
boot();
