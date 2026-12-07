// node tests/pay.test.js
const P = require("../public/js/pay.js");
let ok = 0, bad = 0;
const t = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++; console.log((pass ? "OK   " : "FAIL ") + name + (pass ? "" : `  got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
const W = 10320;

// 1. 근무 쪼개기
t("주간 9~18, 휴게 60 → 480분", P.splitShift({ start: "09:00", end: "18:00", breakMin: 60 }).work, 480);
t("야간 걸침 18~02, 휴게 30 → 야간 240", P.splitShift({ start: "18:00", end: "02:00", breakMin: 30 }).night, 240);
t("야간 걸침 18~02, 휴게 30 → 주간 210", P.splitShift({ start: "18:00", end: "02:00", breakMin: 30 }).day, 210);
t("전부 야간 22~06, 휴게 30 → 야간 450", P.splitShift({ start: "22:00", end: "06:00", breakMin: 30 }).night, 450);

// 2. 주 15시간 미만 → 주휴 없음 (2026-12-07 월 ~ 12-13 일)
let r = P.calcMonth({ wage: W, year: 2026, month: 12, shifts: [
  { date: "2026-12-07", start: "18:00", end: "22:00" }, { date: "2026-12-09", start: "18:00", end: "22:00" }, { date: "2026-12-11", start: "18:00", end: "22:00" } ] });
t("주 12시간 → 기본급", r.items.base, 12 * W);
t("주 12시간 → 주휴 0", r.items.juhyu, 0);

// 3. 주 20시간 → 주휴 4시간분
r = P.calcMonth({ wage: W, year: 2026, month: 12, shifts: ["07", "08", "09", "10", "11"].map(d => ({ date: "2026-12-" + d, start: "17:00", end: "21:00" })) });
t("주 20시간 → 주휴 = 20/40×8×시급", r.items.juhyu, Math.floor(20 / 40 * 8 * W));

// 4. 결근이 있으면 주휴 없음
r = P.calcMonth({ wage: W, year: 2026, month: 12, shifts: [
  { date: "2026-12-07", start: "10:00", end: "16:00" }, { date: "2026-12-08", start: "10:00", end: "16:00" }, { date: "2026-12-09", start: "10:00", end: "16:00" },
  { date: "2026-12-10", start: "10:00", end: "16:00", absent: true } ] });
t("결근 주 → 주휴 0", r.items.juhyu, 0);

// 5. 5인 미만: 야간 가산 없음 / 5인 이상: 야간 50%
const night = [{ date: "2026-12-07", start: "20:00", end: "02:00", breakMin: 0 }];
t("5인 미만 야간 가산 0", P.calcMonth({ wage: W, year: 2026, month: 12, shifts: night }).items.night, 0);
t("5인 이상 야간 4시간 × 50%", P.calcMonth({ wage: W, year: 2026, month: 12, fiveOrMore: true, shifts: night }).items.night, Math.floor(4 * W * .5));

// 6. 5인 이상 하루 10시간 → 연장 2시간 × 50%
r = P.calcMonth({ wage: W, year: 2026, month: 12, fiveOrMore: true, shifts: [{ date: "2026-12-07", start: "08:00", end: "19:00", breakMin: 60 }] });
t("5인 이상 하루 10시간 → 연장 2h", r.minutes.overtime, 120);

// 7. 5인 이상 하루 8시간 × 6일 = 48시간 → 주 연장 8h, 주휴는 40h 상한
r = P.calcMonth({ wage: W, year: 2026, month: 12, fiveOrMore: true, shifts: [7, 8, 9, 10, 11, 12].map(d => ({ date: "2026-12-" + String(d).padStart(2, "0"), start: "09:00", end: "18:00", breakMin: 60 })) });
t("주 48시간 → 주 연장 480분", r.minutes.overtime, 480);
t("주휴는 40시간 상한 = 8h", r.items.juhyu, 8 * W);

// 8. 달 경계: 11/30(월)~12/6(일) 주는 12월 주휴로
r = P.calcMonth({ wage: W, year: 2026, month: 12, shifts: [
  { date: "2026-11-30", start: "10:00", end: "15:00" }, { date: "2026-12-01", start: "10:00", end: "15:00" }, { date: "2026-12-02", start: "10:00", end: "15:00" }, { date: "2026-12-03", start: "10:00", end: "15:00" } ] });
t("달 경계 주: 12월 기본급은 12월 근무만(15h)", r.items.base, 15 * W);
t("달 경계 주: 주휴는 일요일 달(12월)에 20h 기준", r.items.juhyu, Math.floor(20 / 40 * 8 * W));

// 9. 경고
r = P.calcMonth({ wage: 9000, year: 2026, month: 12, shifts: [{ date: "2026-12-07", start: "09:00", end: "18:00", breakMin: 30 }] });
t("최저임금 미만 경고", r.warnings.some(w => w.includes("최저임금")), true);
t("8시간 근무 휴게 30분 경고", r.warnings.some(w => w.includes("최소 60분")), true);

console.log(`\n${ok} 통과 / ${bad} 실패`); process.exit(bad ? 1 : 0);
