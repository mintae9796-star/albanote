# Albanote Android build: powershell -ExecutionPolicy Bypass -File android\build.ps1
# Key: android\secrets\albanote.jks (password file next to it, never printed)
$ErrorActionPreference = "Stop"
$T = "C:\Users\User\.claude\jobs\bb95d02a\tmp"
$BT = "$T\atool_build-tools\android-16"; $JDK = "$T\atool_jdk\jdk-21.0.13.1+2"; $JAR = "$T\atool_platform\android-36\android.jar"
$env:JAVA_HOME = $JDK; $env:Path = "$JDK\bin;$env:Path"
$A = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
$W = Join-Path $env:TEMP ("albanote_build_" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force "$W\cls", "$W\dex" | Out-Null
& "$BT\aapt2.exe" compile --dir "$A\res" -o "$W\res.zip"; if ($LASTEXITCODE) { throw "aapt2 compile" }
& "$BT\aapt2.exe" link -I $JAR --manifest "$A\AndroidManifest.xml" -o "$W\base.apk" "$W\res.zip" --auto-add-overlay; if ($LASTEXITCODE) { throw "aapt2 link" }
$src = Get-ChildItem "$A\src" -Recurse -Filter *.java | ForEach-Object FullName
& "$JDK\bin\javac.exe" -encoding UTF-8 --release 17 -nowarn -classpath $JAR -d "$W\cls" $src; if ($LASTEXITCODE) { throw "javac" }
$cls = Get-ChildItem "$W\cls" -Recurse -Filter *.class | ForEach-Object FullName
& "$BT\d8.bat" --release --min-api 26 --lib $JAR --output "$W\dex" $cls; if ($LASTEXITCODE) { throw "d8" }
Copy-Item "$W\base.apk" "$W\un.apk"
Push-Location "$W\dex"; & "$JDK\bin\jar.exe" uf "$W\un.apk" classes.dex; Pop-Location
& "$BT\zipalign.exe" -f -p 4 "$W\un.apk" "$W\al.apk"; if ($LASTEXITCODE) { throw "zipalign" }
$env:ALBANOTE_KS_PW = (Get-Content "$A\secrets\keystore_pw.txt" -Raw).Trim()
$out = Join-Path $A "albanote.apk"
& "$BT\apksigner.bat" sign --ks "$A\secrets\albanote.jks" --ks-pass env:ALBANOTE_KS_PW --key-pass env:ALBANOTE_KS_PW --out $out "$W\al.apk"; $code = $LASTEXITCODE
Remove-Item Env:\ALBANOTE_KS_PW; if ($code) { throw "apksigner" }
Remove-Item $W -Recurse -Force -Confirm:$false
"OK $out"
