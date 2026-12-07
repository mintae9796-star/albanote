/// 근무를 고칠 때 다른 매장 직원으로 바꾸지 못하게
migrate((app) => {
  const c = app.findCollectionByNameOrId("shifts");
  c.updateRule = "store.owner = @request.auth.id && @request.body.store:isset = false && (@request.body.member:isset = false || @request.body.member.store = store)";
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("shifts");
  c.updateRule = "store.owner = @request.auth.id && @request.body.store:isset = false";
  app.save(c);
});
