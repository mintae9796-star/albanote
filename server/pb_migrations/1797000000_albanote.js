/// 알바노트 기본 컬렉션: 매장 · 직원 · 시급 · 근무 · 대타
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const ts = [{ name: "created", type: "autodate", onCreate: true }, { name: "updated", type: "autodate", onCreate: true, onUpdate: true }];
  const rel = (name, col, req = true, cascade = true) => ({ name, type: "relation", collectionId: col.id, maxSelect: 1, required: req, cascadeDelete: cascade });

  const stores = new Collection({ type: "base", name: "stores", fields: [
    { name: "name", type: "text", required: true, max: 40 },
    { name: "code", type: "text", required: true, min: 6, max: 6 },
    rel("owner", users, true, false),
    { name: "wage", type: "number", required: true, min: 0, onlyInt: true },
    { name: "fiveOrMore", type: "bool" },
    ...ts], indexes: ["CREATE UNIQUE INDEX idx_store_code ON stores (code)"] });
  app.save(stores);

  const members = new Collection({ type: "base", name: "members", fields: [
    rel("store", stores), rel("user", users),
    { name: "name", type: "text", required: true, max: 20 },
    { name: "role", type: "select", required: true, maxSelect: 1, values: ["owner", "staff"] },
    { name: "color", type: "text", max: 9 },
    { name: "active", type: "bool" },
    ...ts], indexes: ["CREATE UNIQUE INDEX idx_member ON members (store, user)"] });
  app.save(members);

  const wages = new Collection({ type: "base", name: "wages", fields: [
    rel("store", stores), rel("member", members),
    { name: "wage", type: "number", required: true, min: 0, onlyInt: true }, ...ts],
    indexes: ["CREATE UNIQUE INDEX idx_wage ON wages (member)"] });
  app.save(wages);

  const shifts = new Collection({ type: "base", name: "shifts", fields: [
    rel("store", stores), rel("member", members),
    { name: "date", type: "text", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    { name: "start", type: "text", required: true, pattern: "^\\d{2}:\\d{2}$" },
    { name: "end", type: "text", required: true, pattern: "^\\d{2}:\\d{2}$" },
    { name: "breakMin", type: "number", min: 0, max: 600, onlyInt: true },
    { name: "status", type: "select", maxSelect: 1, values: ["scheduled", "done", "absent"] },
    { name: "inAt", type: "text" }, { name: "outAt", type: "text" },
    { name: "note", type: "text", max: 200 }, ...ts],
    indexes: ["CREATE INDEX idx_shift_store_date ON shifts (store, date)"] });
  app.save(shifts);

  const swaps = new Collection({ type: "base", name: "swaps", fields: [
    rel("store", stores), rel("shift", shifts), rel("from", members), rel("to", members, false, false),
    { name: "status", type: "select", required: true, maxSelect: 1, values: ["open", "accepted", "approved", "rejected", "cancelled"] },
    { name: "reason", type: "text", max: 200 }, ...ts] });
  app.save(swaps);

  /* 권한: 같은 매장 직원만 보기, 쓰기는 사장님(또는 서버 경로) */
  const member = "store.members_via_store.user ?= @request.auth.id";
  const owner = "store.owner = @request.auth.id";
  stores.listRule = stores.viewRule = "members_via_store.user ?= @request.auth.id"; stores.updateRule = "owner = @request.auth.id"; stores.createRule = null; stores.deleteRule = null; app.save(stores);
  members.listRule = members.viewRule = member; members.updateRule = owner; members.createRule = null; members.deleteRule = null; app.save(members);
  wages.listRule = wages.viewRule = owner + " || member.user = @request.auth.id"; wages.createRule = owner; wages.updateRule = owner; wages.deleteRule = owner; app.save(wages);
  shifts.listRule = shifts.viewRule = member; shifts.createRule = owner + " && member.store = store"; shifts.updateRule = owner + " && @request.body.store:isset = false"; shifts.deleteRule = owner; app.save(shifts);
  swaps.listRule = swaps.viewRule = member; swaps.createRule = null; swaps.updateRule = null; swaps.deleteRule = null; app.save(swaps);
}, (app) => {
  for (const n of ["swaps", "shifts", "wages", "members", "stores"]) { try { app.delete(app.findCollectionByNameOrId(n)); } catch (e) {} }
});
