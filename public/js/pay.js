/* 급여 계산 엔진 (참고용) — 화면과 시험(node)에서 같은 코드를 씁니다.
   규칙 요약 (PLAN.md 참고)
   - 근무 = 출근~퇴근 − 휴게. 자정을 넘는 근무는 시작한 날의 근무 하나로 봄.
   - 휴게는 주간(야간 아닌) 시간에서 먼저 뺌. 주간 시간이 모자라면 야간에서 뺌.
   - 야간(22:00~06:00)·연장(하루 8시간, 주 40시간 초과) 50% 가산은 상시 5인 이상 사업장만.
   - 주휴수당: 월~일 한 주 근로시간 15시간 이상 + 결근 없음 → min(주 시간, 40)/40 × 8시간 × 시급.
     그 주의 일요일이 속한 달에 넣음. 주 40시간 초과 연장도 같은 달에 넣음.
   - 원 단위 내림. */
(function (root) {
  const MIN_WAGE_2026 = 10320;
  const pad = n => String(n).padStart(2, "0");
  const toMin = hm => { const [h, m] = String(hm).split(":").map(Number); return h * 60 + m; };
  const dayNum = ds => { const [y, m, d] = ds.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const fromDayNum = n => { const t = new Date(n * 864e5); return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()); };
  const monday = ds => { const n = dayNum(ds), w = (new Date(n * 864e5).getUTCDay() + 6) % 7; return n - w; };   // 월=0
  /* 한 근무의 분 단위 쪼개기 */
  function splitShift(s) {
    const a = toMin(s.start); let b = toMin(s.end); if (b <= a) b += 1440;      // 자정 넘김
    let night = 0;
    for (let t = a; t < b; t++) { const h = (t % 1440); if (h >= 1320 || h < 360) night++; }   // 22:00~06:00
    const total = b - a, brk = Math.max(0, Math.min(Number(s.breakMin) || 0, total));
    let day = total - night, cut = Math.min(brk, day); day -= cut; night -= (brk - cut);
    return { total, brk, work: day + night, day, night };
  }
  /** @param o {wage, fiveOrMore, year, month, shifts:[{date,start,end,breakMin,absent}]} */
  function calcMonth(o) {
    const wage = Number(o.wage) || 0, five = !!o.fiveOrMore, Y = o.year, M = o.month;
    const inMonth = ds => { const [y, m] = ds.split("-").map(Number); return y === Y && m === M; };
    const warnings = [], rows = [];
    if (wage < MIN_WAGE_2026) warnings.push(`시급 ${wage.toLocaleString("ko-KR")}원은 2026년 최저임금(${MIN_WAGE_2026.toLocaleString("ko-KR")}원)보다 적습니다.`);
    const weeks = new Map();
    for (const s of (o.shifts || []).slice().sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start))) {
      const wk = monday(s.date); if (!weeks.has(wk)) weeks.set(wk, { start: wk, shifts: [], absent: false });
      const W = weeks.get(wk);
      if (s.absent) { W.absent = true; continue; }
      const p = splitShift(s), dayOT = Math.max(0, p.work - 480);
      const needBreak = p.total >= 480 ? 60 : p.total >= 240 ? 30 : 0;
      if (p.brk < needBreak) warnings.push(`${s.date} ${s.start}~${s.end}: 휴게 ${p.brk}분 — 법 기준 최소 ${needBreak}분`);
      const r = { date: s.date, start: s.start, end: s.end, ...p, dayOT, inMonth: inMonth(s.date) };
      W.shifts.push(r); if (r.inMonth) rows.push(r);
    }
    let baseMin = 0, nightMin = 0, otMin = 0, juhyuPay = 0; const weekOut = [];
    for (const r of rows) { baseMin += r.work; if (five) { nightMin += r.night; otMin += r.dayOT; } }
    for (const W of [...weeks.values()].sort((a, b) => a.start - b.start)) {
      const sunday = fromDayNum(W.start + 6); if (!inMonth(sunday)) continue;
      const mins = W.shifts.reduce((a, r) => a + r.work, 0), dayOTsum = W.shifts.reduce((a, r) => a + r.dayOT, 0);
      const weekOT = five ? Math.max(0, mins - 2400 - dayOTsum) : 0; otMin += weekOT;
      let jh = 0, why;
      if (W.absent) why = "결근이 있어 주휴 없음";
      else if (mins < 900) why = "주 15시간 미만";
      else { jh = Math.floor(Math.min(mins, 2400) / 2400 * 8 * wage); why = `${(Math.min(mins, 2400) / 60).toFixed(1)}h ÷ 40 × 8h × 시급`; }
      juhyuPay += jh;
      weekOut.push({ from: fromDayNum(W.start), to: sunday, hours: +(mins / 60).toFixed(2), juhyu: jh, weekOT, note: why });
    }
    const base = Math.floor(baseMin / 60 * wage), night = Math.floor(nightMin / 60 * wage * .5), overtime = Math.floor(otMin / 60 * wage * .5);
    const total = base + night + overtime + juhyuPay;
    return {
      wage, fiveOrMore: five, total, items: { base, night, overtime, juhyu: juhyuPay },
      minutes: { work: baseMin, night: nightMin, overtime: otMin }, shifts: rows, weeks: weekOut, warnings,
      note: five ? "상시 5인 이상: 야간·연장 50% 가산 포함" : "상시 5인 미만: 야간·연장 가산 없음 (근로기준법 제11조)"
    };
  }
  const api = { calcMonth, splitShift, MIN_WAGE_2026 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Pay = api;
})(typeof self !== "undefined" ? self : this);
