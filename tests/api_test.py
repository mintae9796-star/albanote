# python -X utf8 tests/api_test.py   (start.ps1 로 서버를 먼저 띄울 것 · 시험용 계정만 만듦)
import json, urllib.request, urllib.error, random, string
B = "http://127.0.0.1:8890"
def c(m, p, body=None, t=None):
    hd = {"Content-Type": "application/json"}
    if t: hd["Authorization"] = t
    try:
        r = urllib.request.urlopen(urllib.request.Request(B + p, data=json.dumps(body).encode() if body is not None else None, headers=hd, method=m), timeout=20); x = r.read(); return r.status, (json.loads(x) if x else {})
    except urllib.error.HTTPError as e:
        x = e.read()
        try: return e.code, json.loads(x)
        except Exception: return e.code, {}
res = []
def ok(v, n): res.append(bool(v)); print("OK  " if v else "FAIL", n)
tag = "".join(random.choice(string.ascii_lowercase) for _ in range(5))
def user(n):
    em = f"{n}.{tag}@albanote.test"
    c("POST", "/api/collections/users/records", {"email": em, "password": "Test123456", "passwordConfirm": "Test123456", "name": n})
    return c("POST", "/api/collections/users/auth-with-password", {"identity": em, "password": "Test123456"})[1]["token"]
boss, kim, lee, out = user("사장"), user("김알바"), user("이알바"), user("외부인")
s, r = c("POST", "/api/an/store", {"name": "시험 카페", "wage": 10320, "fiveOrMore": False, "myName": "사장"}, boss)
ok(s == 200 and len(r.get("code", "")) == 6, "매장 만들기 + 초대 코드")
store, code = r["store"], r["code"]
ok(c("POST", "/api/an/join", {"code": "ZZZZZZ"}, kim)[0] == 400, "틀린 코드 거절")
ok(c("POST", "/api/an/join", {"code": code.lower()}, kim)[0] == 200, "김알바 합류 (소문자 코드도)")
ok(c("POST", "/api/an/join", {"code": code}, lee)[0] == 200, "이알바 합류")
ok(c("POST", "/api/an/join", {"code": code}, kim)[1].get("already") is True, "두 번 합류해도 한 번")
mem = {m["name"]: m for m in c("GET", f"/api/collections/members/records?filter=(store='{store}')", t=boss)[1]["items"]}
ok(len(mem) == 3 and mem["사장"]["role"] == "owner", "직원 3명, 사장님 역할")
ok(c("GET", f"/api/collections/members/records?filter=(store='{store}')", t=out)[1].get("totalItems") == 0, "외부인은 직원 목록 못 봄")
# 시급: 사장님만 쓰고, 직원은 자기 것만 봄
ok(c("POST", "/api/collections/wages/records", {"store": store, "member": mem["김알바"]["id"], "wage": 11000}, boss)[0] == 200, "사장님이 김알바 시급 설정")
ok(c("POST", "/api/collections/wages/records", {"store": store, "member": mem["이알바"]["id"], "wage": 99999}, kim)[0] in (400, 403), "알바는 시급 못 씀")
ok(c("GET", "/api/collections/wages/records", t=lee)[1].get("totalItems") == 0, "이알바는 김알바 시급 못 봄")
ok(c("GET", "/api/collections/wages/records", t=kim)[1].get("totalItems") == 1, "김알바는 자기 시급만 봄")
# 근무: 사장님만 만듦
s, sh = c("POST", "/api/collections/shifts/records", {"store": store, "member": mem["김알바"]["id"], "date": "2026-12-08", "start": "18:00", "end": "23:00", "breakMin": 30, "status": "scheduled"}, boss)
ok(s == 200, "사장님이 근무 넣기")
ok(c("POST", "/api/collections/shifts/records", {"store": store, "member": mem["김알바"]["id"], "date": "2026-12-09", "start": "18:00", "end": "23:00"}, kim)[0] in (400, 403), "알바는 근무 못 넣음")
ok(c("PATCH", f"/api/collections/shifts/records/{sh['id']}", {"start": "10:00"}, kim)[0] in (400, 403, 404), "알바는 근무 못 고침")
ok(c("GET", f"/api/collections/shifts/records?filter=(store='{store}')", t=lee)[1].get("totalItems") == 1, "같은 매장 직원은 근무표 봄")
# 출퇴근
ok(c("POST", "/api/an/punch", {"shift": sh["id"], "action": "in"}, lee)[0] == 403, "남의 근무 출근 거절")
ok(c("POST", "/api/an/punch", {"shift": sh["id"], "action": "out"}, kim)[0] == 400, "출근 전 퇴근 거절")
s, p = c("POST", "/api/an/punch", {"shift": sh["id"], "action": "in"}, kim); ok(s == 200 and p["inAt"], "김알바 출근")
s, p = c("POST", "/api/an/punch", {"shift": sh["id"], "action": "out"}, kim); ok(s == 200 and p["outAt"], "김알바 퇴근")
# 대타
s, sh2 = c("POST", "/api/collections/shifts/records", {"store": store, "member": mem["김알바"]["id"], "date": "2026-12-12", "start": "12:00", "end": "18:00", "breakMin": 30, "status": "scheduled"}, boss)
s, w = c("POST", "/api/an/swap", {"action": "request", "shift": sh2["id"], "reason": "가족 행사"}, kim); ok(s == 200, "김알바 대타 요청")
ok(c("POST", "/api/an/swap", {"action": "request", "shift": sh2["id"]}, kim)[0] == 400, "같은 근무 중복 요청 거절")
ok(c("POST", "/api/an/swap", {"action": "approve", "id": w["id"]}, boss)[0] == 400, "받을 사람 없으면 승인 불가")
ok(c("POST", "/api/an/swap", {"action": "accept", "id": w["id"]}, kim)[0] == 400, "내 요청 내가 수락 불가")
ok(c("POST", "/api/an/swap", {"action": "accept", "id": w["id"]}, lee)[0] == 200, "이알바 수락")
ok(c("POST", "/api/an/swap", {"action": "approve", "id": w["id"]}, lee)[0] == 403, "알바는 승인 불가")
ok(c("POST", "/api/an/swap", {"action": "approve", "id": w["id"]}, boss)[0] == 200, "사장님 승인")
ok(c("GET", f"/api/collections/shifts/records/{sh2['id']}", t=boss)[1]["member"] == mem["이알바"]["id"], "승인하면 근무가 이알바로 바뀜")
ok(c("POST", "/api/an/swap", {"action": "accept", "id": w["id"]}, out)[0] == 403, "외부인 수락 거절")
# 출퇴근 확인: 알바가 찍은 시간은 사장님이 확인해야 급여 값(aStart/aEnd)이 생김
ok(c("PATCH", f"/api/collections/shifts/records/{sh['id']}", {"confirmed": True, "aStart": "09:00", "aEnd": "23:00"}, boss)[0] in (400, 403, 404), "사장님도 일반 수정으로는 확인 값 못 넣음")
ok(c("PATCH", f"/api/collections/shifts/records/{sh['id']}", {"inAt": "2026-12-08 10:00"}, boss)[0] in (400, 403, 404), "찍은 시간(inAt)은 아무도 일반 수정 불가")
ok(c("POST", "/api/an/confirm", {"shift": sh["id"], "mode": "punch"}, kim)[0] == 403, "알바는 확인 불가")
s, cf = c("POST", "/api/an/confirm", {"shift": sh["id"], "mode": "punch"}, boss)
got = c("GET", f"/api/collections/shifts/records/{sh['id']}", t=boss)[1]
ok(s == 200 and got["confirmed"] and got["aStart"] == got["inAt"][11:16], "사장님 '찍은 시간 그대로' 확인")
s, cf = c("POST", "/api/an/confirm", {"shift": sh["id"], "mode": "edit", "start": "18:00", "end": "22:50", "breakMin": 20}, boss)
got = c("GET", f"/api/collections/shifts/records/{sh['id']}", t=boss)[1]
ok(s == 200 and got["aStart"] == "18:00" and got["aEnd"] == "22:50" and got["aBreak"] == 20 and got["inAt"], "시간 고쳐서 확인 (찍은 기록은 남음)")
ok(c("POST", "/api/an/confirm", {"shift": sh["id"], "mode": "edit", "start": "25:99", "end": "x"}, boss)[0] == 400, "잘못된 시간 거절")
ok(c("POST", "/api/an/confirm", {"shift": sh["id"], "mode": "undo"}, boss)[0] == 200 and not c("GET", f"/api/collections/shifts/records/{sh['id']}", t=boss)[1]["confirmed"], "확인 취소")
s, sh3 = c("POST", "/api/collections/shifts/records", {"store": store, "member": mem["김알바"]["id"], "date": "2026-12-15", "start": "18:00", "end": "22:00", "status": "scheduled"}, boss)
ok(c("POST", "/api/an/confirm", {"shift": sh3["id"], "mode": "punch"}, boss)[0] == 400, "안 찍은 근무는 '찍은 시간'으로 확인 불가")
ok(c("POST", "/api/collections/shifts/records", {"store": store, "member": mem["김알바"]["id"], "date": "2026-12-16", "start": "18:00", "end": "22:00", "confirmed": True}, boss)[0] in (400, 403), "새 근무에 확인 값 못 넣음")
print(f"\n{sum(res)} / {len(res)} 통과")
