/// <reference path="../pb_data/types.d.ts" />
/* 알바노트 서버 경로 — 매장 만들기, 초대 코드 합류, 출퇴근, 대타 */

// 매장 만들기: 만든 사람이 사장님
routerAdd("POST", "/api/an/store", (e) => {
  const L = require(`${__hooks}/lib.js`), b = L.body(e), u = e.auth;
  const name = L.str(b.name, 40), wage = Math.round(Number(b.wage) || 0);
  if (!name) throw L.bad("매장 이름을 적어 주세요.");
  if (wage < 0 || wage > 1000000) throw L.bad("시급을 확인해 주세요.");
  let out;
  $app.runInTransaction((tx) => {
    const s = new Record(tx.findCollectionByNameOrId("stores"));
    s.set("name", name); s.set("code", L.newCode(tx)); s.set("owner", u.id); s.set("wage", wage); s.set("fiveOrMore", !!b.fiveOrMore); tx.save(s);
    const m = new Record(tx.findCollectionByNameOrId("members"));
    m.set("store", s.id); m.set("user", u.id); m.set("name", L.str(b.myName || u.getString("name") || "사장님", 20)); m.set("role", "owner"); m.set("color", L.COLORS[0]); m.set("active", true); tx.save(m);
    out = { store: s.id, code: s.getString("code") };
  });
  return e.json(200, out);
}, $apis.requireAuth("users"));

// 초대 코드로 합류
routerAdd("POST", "/api/an/join", (e) => {
  const L = require(`${__hooks}/lib.js`), b = L.body(e), u = e.auth;
  const code = L.str(b.code, 6).toUpperCase(), name = L.str(b.name || u.getString("name"), 20);
  if (!name) throw L.bad("이름을 적어 주세요.");
  let s; try { s = $app.findFirstRecordByFilter("stores", "code = {:c}", { c: code }); } catch (err) { throw L.bad("초대 코드가 맞지 않습니다."); }
  let m; try { m = $app.findFirstRecordByFilter("members", "store = {:s} && user = {:u}", { s: s.id, u: u.id }); } catch (err) { m = null; }
  if (m) { if (!m.getBool("active")) { m.set("active", true); $app.save(m); } return e.json(200, { store: s.id, already: true }); }
  const n = $app.countRecords("members", $dbx.hashExp({ store: s.id }));
  if (n >= 50) throw L.bad("이 매장은 직원이 너무 많습니다.");
  m = new Record($app.findCollectionByNameOrId("members"));
  m.set("store", s.id); m.set("user", u.id); m.set("name", name); m.set("role", "staff"); m.set("color", L.COLORS[n % L.COLORS.length]); m.set("active", true); $app.save(m);
  return e.json(200, { store: s.id });
}, $apis.requireAuth("users"));

// 출퇴근: 내 근무만
routerAdd("POST", "/api/an/punch", (e) => {
  const L = require(`${__hooks}/lib.js`), b = L.body(e), u = e.auth;
  let sh; try { sh = $app.findRecordById("shifts", L.str(b.shift, 30)); } catch (err) { throw L.bad("근무를 찾지 못했습니다."); }
  const me = L.memberOf($app, sh.getString("store"), u.id);
  if (!me || me.id !== sh.getString("member")) throw new ForbiddenError("내 근무만 출퇴근을 찍을 수 있습니다.");
  const now = L.nowKST();
  if (b.action === "in") { if (sh.getString("inAt")) throw L.bad("이미 출근을 찍었습니다."); sh.set("inAt", now); }
  else if (b.action === "out") { if (!sh.getString("inAt")) throw L.bad("출근을 먼저 찍어 주세요."); if (sh.getString("outAt")) throw L.bad("이미 퇴근을 찍었습니다."); sh.set("outAt", now); sh.set("status", "done"); }
  else throw L.bad("잘못된 요청입니다.");
  $app.save(sh);
  return e.json(200, { inAt: sh.getString("inAt"), outAt: sh.getString("outAt") });
}, $apis.requireAuth("users"));

// 출퇴근 확인 (사장님): mode = punch(찍은 시간 그대로) | plan(근무표 시간) | edit(고친 시간) | undo(확인 취소)
routerAdd("POST", "/api/an/confirm", (e) => {
  const L = require(`${__hooks}/lib.js`), b = L.body(e), u = e.auth;
  let sh; try { sh = $app.findRecordById("shifts", L.str(b.shift, 30)); } catch (err) { throw L.bad("근무를 찾지 못했습니다."); }
  const st = $app.findRecordById("stores", sh.getString("store"));
  if (st.getString("owner") !== u.id) throw new ForbiddenError("사장님만 확인할 수 있습니다.");
  const hm = v => /^\d{2}:\d{2}$/.test(String(v || "")) ? String(v) : null;
  if (b.mode === "undo") { sh.set("confirmed", false); sh.set("aStart", ""); sh.set("aEnd", ""); sh.set("aBreak", 0); sh.set("confirmedAt", ""); $app.save(sh); return e.json(200, { ok: true }); }
  let s, en, br = Number.isFinite(+b.breakMin) ? Math.max(0, Math.min(600, Math.round(+b.breakMin))) : (sh.getInt("breakMin") || 0);
  if (b.mode === "punch") {
    if (!sh.getString("inAt") || !sh.getString("outAt")) throw L.bad("출근과 퇴근을 모두 찍은 근무만 그대로 확인할 수 있습니다.");
    s = sh.getString("inAt").slice(11, 16); en = sh.getString("outAt").slice(11, 16);
  } else if (b.mode === "plan") { s = sh.getString("start"); en = sh.getString("end"); }
  else if (b.mode === "edit") { s = hm(b.start); en = hm(b.end); if (!s || !en) throw L.bad("시간을 확인해 주세요."); }
  else throw L.bad("잘못된 요청입니다.");
  sh.set("aStart", s); sh.set("aEnd", en); sh.set("aBreak", br); sh.set("confirmed", true); sh.set("confirmedAt", L.nowKST()); sh.set("status", "done");
  $app.save(sh);
  return e.json(200, { aStart: s, aEnd: en, aBreak: br });
}, $apis.requireAuth("users"));

// 대타: 요청 → 수락 → 사장님 승인
routerAdd("POST", "/api/an/swap", (e) => {
  const L = require(`${__hooks}/lib.js`), b = L.body(e), u = e.auth, act = b.action;
  if (act === "request") {
    let sh; try { sh = $app.findRecordById("shifts", L.str(b.shift, 30)); } catch (err) { throw L.bad("근무를 찾지 못했습니다."); }
    const me = L.memberOf($app, sh.getString("store"), u.id);
    if (!me || me.id !== sh.getString("member")) throw new ForbiddenError("내 근무만 대타를 요청할 수 있습니다.");
    try { $app.findFirstRecordByFilter("swaps", "shift = {:s} && (status = 'open' || status = 'accepted')", { s: sh.id }); throw L.bad("이미 대타 요청 중인 근무입니다."); } catch (err) { if (err instanceof BadRequestError) throw err; }
    const w = new Record($app.findCollectionByNameOrId("swaps"));
    w.set("store", sh.getString("store")); w.set("shift", sh.id); w.set("from", me.id); w.set("status", "open"); w.set("reason", L.str(b.reason, 200)); $app.save(w);
    return e.json(200, { id: w.id });
  }
  let w; try { w = $app.findRecordById("swaps", L.str(b.id, 30)); } catch (err) { throw L.bad("대타 요청을 찾지 못했습니다."); }
  const store = $app.findRecordById("stores", w.getString("store")), me = L.memberOf($app, store.id, u.id);
  if (!me) throw new ForbiddenError("이 매장 직원이 아닙니다.");
  const isOwner = store.getString("owner") === u.id, st = w.getString("status");
  if (act === "accept") {
    if (st !== "open") throw L.bad("이미 처리된 요청입니다.");
    if (me.id === w.getString("from")) throw L.bad("내 요청은 내가 받을 수 없습니다.");
    w.set("to", me.id); w.set("status", "accepted"); $app.save(w); return e.json(200, { status: "accepted" });
  }
  if (act === "cancel") {
    if (me.id !== w.getString("from") && !isOwner) throw new ForbiddenError("요청한 사람이나 사장님만 취소할 수 있습니다.");
    if (st !== "open" && st !== "accepted") throw L.bad("이미 처리된 요청입니다.");
    w.set("status", "cancelled"); $app.save(w); return e.json(200, { status: "cancelled" });
  }
  if (act === "approve" || act === "reject") {
    if (!isOwner) throw new ForbiddenError("사장님만 승인할 수 있습니다.");
    if (st !== "accepted") throw L.bad("받을 사람이 정해진 요청만 승인할 수 있습니다.");
    $app.runInTransaction((tx) => {
      if (act === "approve") { const sh = tx.findRecordById("shifts", w.getString("shift")); sh.set("member", w.getString("to")); sh.set("note", L.str((sh.getString("note") + " 대타").trim(), 200)); tx.save(sh); }
      w.set("status", act === "approve" ? "approved" : "rejected"); tx.save(w);
    });
    return e.json(200, { status: w.getString("status") });
  }
  throw L.bad("잘못된 요청입니다.");
}, $apis.requireAuth("users"));
