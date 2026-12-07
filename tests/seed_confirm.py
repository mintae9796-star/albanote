# 예시 매장: 사흘 전까지의 지난 근무는 사장님 확인 완료, 그 뒤는 확인 대기로 둠 (개발 서버 전용)
import json, urllib.request, urllib.parse, datetime
B = "http://127.0.0.1:8890"
def c(m, p, body=None, t=None):
    hd = {"Content-Type": "application/json"}
    if t: hd["Authorization"] = t
    try:
        r = urllib.request.urlopen(urllib.request.Request(B + p, data=json.dumps(body).encode() if body is not None else None, headers=hd, method=m), timeout=20); return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, {}
boss = c("POST", "/api/collections/users/auth-with-password", {"identity": "owner@demo.albanote.test", "password": "Demo12345!"})[1]["token"]
cut = (datetime.date.today() - datetime.timedelta(days=3)).isoformat()
items = c("GET", "/api/collections/shifts/records?perPage=500&filter=" + urllib.parse.quote(f"date<'{cut}' && confirmed=false && status!='absent'"), t=boss)[1].get("items", [])
n = sum(1 for s in items if c("POST", "/api/an/confirm", {"shift": s["id"], "mode": "punch" if s.get("inAt") and s.get("outAt") else "plan"}, boss)[0] == 200)
print("확인 완료로 바꾼 근무", n)
