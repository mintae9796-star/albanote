# 알바노트

매장 근무표 · 출퇴근 · 대타 · 급여(주휴수당 포함)를 한곳에서 관리하는 웹앱(PWA). 개인 프로젝트.

## 실행 (이 PC 개발 서버)
```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1     # http://127.0.0.1:8890
node tests\pay.test.js                                   # 급여 엔진 시험 17개
python -X utf8 tests\api_test.py                         # 서버 기능·권한 시험 28개 (서버 켠 뒤)
python -X utf8 tests\seed_demo.py                        # 예시 매장 넣기 (처음 한 번)
```
- 예시 계정(개발 서버 전용, 비밀번호 `Demo12345!`): `owner@demo.albanote.test`(사장님), `mina@` · `jun@` · `seo@` · `hyun@demo.albanote.test`(알바)
- 개발용 관리자: `dev@albanote.test` / `DevPass12345` — http://127.0.0.1:8890/_/  (실제 서버에서는 쓰지 말 것)

## 구조
- `public/` 화면 (빌드 없음): `index.html`, `js/app.js`(화면), `js/pay.js`(급여 엔진), `css/app.css`, `sw.js`·`manifest.webmanifest`(홈 화면 설치)
- `server/pb_migrations/` 컬렉션·권한: stores, members, wages, shifts, swaps
- `server/pb_hooks/` 서버 경로: 매장 만들기, 초대 코드 합류, 출퇴근, 대타(요청→수락→승인)

## 권한 요약
- 같은 매장 직원만 근무표·대타를 봄. 근무 넣기·고치기는 사장님만.
- 시급은 사장님과 본인만 봄. 출퇴근은 본인 근무만.

## 다음 할 일
- 위치·QR 출퇴근, 웹 푸시 알림(근무 전날·대타), AI 근무표 초안, 급여명세서 PDF
- 실제 서버 올리기 (클라우드) + https (홈 화면 설치·푸시에 필요)

## 처음 받았을 때
- PocketBase 0.40.5 (Windows) 를 받아 `server\pocketbase.exe` 로 두기 (실행 파일은 저장소에 없음)
- 안드로이드 서명 키는 `android\secrets\` 에 따로 만들기 (저장소에 없음)
