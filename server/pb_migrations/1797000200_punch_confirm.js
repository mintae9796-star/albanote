/// 출퇴근 확인: 알바가 찍은 시간(inAt/outAt)은 그대로 두고, 사장님이 확인한 시간(aStart/aEnd/aBreak)만 급여에 씀
migrate((app) => {
  const c = app.findCollectionByNameOrId("shifts");
  c.fields.add(new BoolField({ name: "confirmed" }));
  c.fields.add(new TextField({ name: "aStart", pattern: "^(\\d{2}:\\d{2})?$" }));
  c.fields.add(new TextField({ name: "aEnd", pattern: "^(\\d{2}:\\d{2})?$" }));
  c.fields.add(new NumberField({ name: "aBreak", min: 0, max: 600, onlyInt: true }));
  c.fields.add(new TextField({ name: "confirmedAt" }));
  /* 사장님도 근무표 화면(PATCH)으로는 확인 값을 못 바꿈 → 확인은 /api/an/confirm 경로로만 (기록이 남음) */
  c.updateRule = "store.owner = @request.auth.id && @request.body.store:isset = false && (@request.body.member:isset = false || @request.body.member.store = store)"
    + " && @request.body.confirmed:isset = false && @request.body.aStart:isset = false && @request.body.aEnd:isset = false && @request.body.aBreak:isset = false && @request.body.confirmedAt:isset = false"
    + " && @request.body.inAt:isset = false && @request.body.outAt:isset = false";
  c.createRule = "store.owner = @request.auth.id && member.store = store && @request.body.confirmed:isset = false && @request.body.inAt:isset = false && @request.body.outAt:isset = false";
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("shifts");
  for (const n of ["confirmed", "aStart", "aEnd", "aBreak", "confirmedAt"]) c.fields.removeByName(n);
  app.save(c);
});
