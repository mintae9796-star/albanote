# 예시 데이터 (개발 서버 전용): python -X utf8 tests/seed_demo.py
# 예시 계정 (비밀번호 모두 Demo12345!): owner@demo.albanote.test (사장님), mina@ / jun@ / seo@ / hyun@demo.albanote.test (알바)
import json, urllib.request, urllib.error, datetime, random
B = "http://127.0.0.1:8890"; PW = "Demo12345!"
def c(m, p, body=None, t=None):
    hd = {"Content-Type": "application/json"}
    if t: hd["Authorization"] = t
    try:
        r = urllib.request.urlopen(urllib.request.Request(B + p, data=json.dumps(body).encode() if body is not None else None, headers=hd, method=m), timeout=20); x = r.read(); return r.status, (json.loads(x) if x else {})
    except urllib.error.HTTPError as e:
        x = e.read()
        try: return e.code, json.loads(x)
        except Exception: return e.code, {}
su = c("POST", "/api/collections/_superusers/auth-with-password", {"identity": "dev@albanote.test", "password": "DevPass12345"})[1]["token"]
def acct(u, name):
    em = f"{u}@demo.albanote.test"
    c("POST", "/api/collections/users/records", {"email": em, "password": PW, "passwordConfirm": PW, "name": name})
    return c("POST", "/api/collections/users/auth-with-password", {"identity": em, "password": PW})[1]["token"]
boss = acct("owner", "정사장")
mine = [m for m in c("GET", "/api/collections/members/records?perPage=50", t=boss)[1].get("items", [])]
if mine:
    print("이미 예시 매장이 있음 — 서버 pb_data 를 지우고 다시 하면 새로 만듦"); raise SystemExit
s, r = c("POST", "/api/an/store", {"name": "행복곱창 강남점 (예시)", "wage": 10320, "fiveOrMore": False, "myName": "정사장"}, boss); store, code = r["store"], r["code"]
staff = {}
for u, n in (("mina", "김민아"), ("jun", "이준"), ("seo", "박서연"), ("hyun", "최현우")):
    t = acct(u, n); c("POST", "/api/an/join", {"code": code, "name": n}, t); staff[n] = t
mem = {m["name"]: m["id"] for m in c("GET", f"/api/collections/members/records?filter=(store='{store}')&perPage=50", t=boss)[1]["items"]}
c("POST", "/api/collections/wages/records", {"store": store, "member": mem["최현우"], "wage": 11000}, boss)
today = datetime.date.today(); mon = today - datetime.timedelta(days=today.weekday())
PLAN = {0: [("김민아", "17:00", "22:00", 30), ("이준", "18:00", "23:30", 30)], 1: [("박서연", "17:00", "22:00", 30), ("이준", "18:00", "23:30", 30)],
        2: [("김민아", "17:00", "22:00", 30), ("최현우", "18:00", "24:00", 30)], 3: [("박서연", "17:00", "22:00", 30), ("이준", "18:00", "23:30", 30)],
        4: [("김민아", "17:00", "23:00", 30), ("최현우", "17:00", "24:00", 60), ("박서연", "18:00", "23:00", 30)],
        5: [("김민아", "12:00", "18:00", 30), ("이준", "16:00", "24:00", 60), ("최현우", "17:00", "24:00", 60)], 6: [("박서연", "12:00", "18:00", 30), ("이준", "16:00", "22:00", 30)]}
ids = []
for wk in (-2, -1, 0, 1):
    for d, rows in PLAN.items():
        day = mon + datetime.timedelta(days=wk * 7 + d)
        for n, a, b, br in rows:
            end = "00:00" if b == "24:00" else b
            s, sh = c("POST", "/api/collections/shifts/records", {"store": store, "member": mem[n], "date": day.isoformat(), "start": a, "end": end, "breakMin": br, "status": "scheduled"}, boss)
            if s != 200: print("fail", sh); continue
            if day < today:   # 지난 근무: 실제 출퇴근(몇 분 차이) 넣기 — 개발용 관리자로 직접 기록
                if wk == -1 and d == 3 and n == "박서연": c("PATCH", f"/api/collections/shifts/records/{sh['id']}", {"status": "absent"}, su); continue
                ia = (datetime.datetime.combine(day, datetime.time.fromisoformat(a)) + datetime.timedelta(minutes=random.choice([-5, -2, 0, 3]))).strftime("%Y-%m-%d %H:%M")
                oa = (datetime.datetime.combine(day, datetime.time.fromisoformat(end)) + datetime.timedelta(days=1 if end == "00:00" else 0) + datetime.timedelta(minutes=random.choice([0, 2, 5]))).strftime("%Y-%m-%d %H:%M")
                c("PATCH", f"/api/collections/shifts/records/{sh['id']}", {"inAt": ia, "outAt": oa, "status": "done"}, su)
            ids.append((n, day, sh["id"]))
# 대타: 다음 주 이준 근무 하나 요청 → 김민아 수락 (사장님 승인 대기)
x = next(i for n, day, i in ids if n == "이준" and day > today + datetime.timedelta(days=6))
s, w = c("POST", "/api/an/swap", {"action": "request", "shift": x, "reason": "학교 시험"}, staff["이준"]); c("POST", "/api/an/swap", {"action": "accept", "id": w["id"]}, staff["김민아"])
y = next(i for n, day, i in ids if n == "박서연" and day > today + datetime.timedelta(days=8))
c("POST", "/api/an/swap", {"action": "request", "shift": y, "reason": "가족 행사"}, staff["박서연"])
print("예시 매장", store, "초대 코드", code, "근무", len(ids))

