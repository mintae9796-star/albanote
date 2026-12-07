// 앱 안 화면 점검 (개발용): node tests/cdp.mjs "자바스크립트 식"   — adb forward tcp:9333 localabstract:webview_devtools_remote_<pid> 먼저
const list = await (await fetch("http://127.0.0.1:9333/json")).json();
const ws = new WebSocket(list[0].webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
const expr = process.argv[2] || "location.href";
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, awaitPromise: true, returnByValue: true } }));
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id === 1) { console.log(JSON.stringify(m.result?.result?.value ?? m.result, null, 1)); ws.close(); } };
