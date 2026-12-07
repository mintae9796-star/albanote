/* 알바노트 서버 공용 함수 (pb_hooks 는 핸들러마다 require 해서 씀) */
function bad(msg) { return new BadRequestError(msg); }
function body(e) { return e.requestInfo().body || {}; }
function memberOf(app, storeId, userId) {
  try { return app.findFirstRecordByFilter("members", "store = {:s} && user = {:u} && active = true", { s: storeId, u: userId }); } catch (err) { return null; }
}
function newCode(app) {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let k = 0; k < 20; k++) {
    let c = ""; for (let i = 0; i < 6; i++) c += A[Math.floor(Math.random() * A.length)];
    try { app.findFirstRecordByFilter("stores", "code = {:c}", { c }); } catch (err) { return c; }
  }
  throw bad("초대 코드를 만들지 못했습니다. 다시 시도해 주세요.");
}
const COLORS = ["#5B5BD6", "#E5484D", "#12A594", "#F76B15", "#8E4EC6", "#0090FF", "#D6409F", "#46A758"];
function nowKST() { const d = new Date(Date.now() + 9 * 3600e3); return d.toISOString().slice(0, 16).replace("T", " "); }   // "2026-12-07 18:02"
function str(v, max) { v = String(v == null ? "" : v).trim(); return v.slice(0, max); }
module.exports = { bad, body, memberOf, newCode, COLORS, nowKST, str };
