# 포트폴리오용 앱 화면 캡처 (개발용): 예시 계정으로 바꿔 가며 화면을 열고 폰 화면을 찍음
param([string]$who = "mina", [string]$go = "home", [string]$name = "x", [string]$js = "")
$adb = "C:\NSServer\tools\platform-tools\adb.exe"; Set-Location (Split-Path -Parent $PSScriptRoot)
$login = "(async()=>{const r=await (await fetch('/api/collections/users/auth-with-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identity:'$who@demo.albanote.test',password:'Demo12345!'})})).json();localStorage.setItem('an.auth',JSON.stringify({token:r.token,user:r.record}));location.hash='#$go';location.reload();return 'ok'})()"
node tests\cdp.mjs $login | Out-Null
Start-Sleep 4
if ($js) { node tests\cdp.mjs $js | Out-Null; Start-Sleep 2 }
& $adb shell screencap -p /sdcard/Download/cap.png | Out-Null
& $adb pull /sdcard/Download/cap.png "docs\shots\raw-$name.png" | Out-Null
& $adb shell rm /sdcard/Download/cap.png | Out-Null
"docs\shots\raw-$name.png"
