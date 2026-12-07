# Albanote dev server: http://127.0.0.1:8890
# Dev superuser (this PC only): dev@albanote.test / DevPass12345 - never use on a real server
$Root = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
$S = Join-Path $Root "server"
Get-CimInstance Win32_Process -Filter "Name='pocketbase.exe'" | Where-Object { $_.CommandLine -like "*shift-app*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false }
Start-Sleep 1
$exe = Join-Path $S "pocketbase.exe"
$args2 = @("serve", "--http", "127.0.0.1:8890", "--dir", (Join-Path $S "pb_data"), "--hooksDir", (Join-Path $S "pb_hooks"), "--migrationsDir", (Join-Path $S "pb_migrations"), "--publicDir", (Join-Path $Root "public"))
Start-Process -FilePath $exe -ArgumentList $args2 -RedirectStandardOutput (Join-Path $S "out.log") -RedirectStandardError (Join-Path $S "err.log") -WindowStyle Hidden
Start-Sleep 3
"http://127.0.0.1:8890"
