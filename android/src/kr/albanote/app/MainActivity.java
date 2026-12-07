package kr.albanote.app;
import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
/** 알바노트 앱: 화면은 웹(같은 코드)을 담고, 알림·진동·뒤로가기·연결 오류는 앱이 직접 처리 */
public class MainActivity extends Activity {
  static final String DEFAULT_URL = "http://127.0.0.1:8890/";
  private WebView web; private FrameLayout root; private View errorView; private float d;
  static SharedPreferences prefs(android.content.Context c) { return c.getSharedPreferences("app", MODE_PRIVATE); }
  static String server(android.content.Context c) { return prefs(c).getString("server", DEFAULT_URL); }

  @SuppressLint("SetJavaScriptEnabled")
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); d = getResources().getDisplayMetrics().density;
    root = new FrameLayout(this); root.setBackgroundColor(0xFFF4F5F8); setContentView(root);
    root.setOnApplyWindowInsetsListener((v, in) -> { android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime()); v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED; });
    if (server(this).startsWith("http://127.0.0.1")) WebView.setWebContentsDebuggingEnabled(true);   // 개발 서버일 때만 화면 점검 허용
    web = new WebView(this); root.addView(web);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " AlbanoteApp/0.1");
    web.addJavascriptInterface(new Bridge(this), "AlbaApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl(); if (u.toString().startsWith(server(MainActivity.this))) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (RuntimeException e) { } return true;   // 바깥 링크는 브라우저로
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) showError(); }
      @Override public void onPageFinished(WebView v, String url) { if (errorView != null && !url.startsWith("about:")) { root.removeView(errorView); errorView = null; } }
    });
    web.setWebChromeClient(new WebChromeClient());
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
    open(getIntent());
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); open(i); }
  /** albanote://join?code=ABC123 (초대 링크) 또는 알림에서 연 화면 */
  private void open(Intent i) {
    String hash = "#home"; Uri u = i == null ? null : i.getData();
    if (u != null && "join".equals(u.getHost()) && u.getQueryParameter("code") != null) hash = "#join=" + u.getQueryParameter("code").replaceAll("[^A-Za-z0-9]", "");
    if (i != null && i.getStringExtra("hash") != null) hash = i.getStringExtra("hash");
    web.loadUrl(server(this) + hash);
  }
  @Override public void onBackPressed() {
    if (errorView != null) { finish(); return; }
    web.evaluateJavascript("(function(){var h=location.hash||'#home';if(document.querySelector('dialog[open]')){document.querySelector('dialog[open]').close();return 'dlg';}if(h.indexOf('#home')!==0){location.hash='#home';return 'home';}return 'exit';})()",
      r -> { if (r != null && r.contains("exit")) finish(); });
  }
  /** 서버에 못 붙을 때: 다시 시도 + 서버 주소 바꾸기 */
  private void showError() {
    if (errorView != null) return;
    LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setGravity(Gravity.CENTER); box.setBackgroundColor(0xFFF4F5F8); int p = (int) (28 * d); box.setPadding(p, p, p, p);
    TextView t = new TextView(this); t.setText("알바노트에 연결하지 못했어요"); t.setTextSize(22); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(0xFF141B2E); t.setGravity(Gravity.CENTER);
    TextView s = new TextView(this); s.setText("인터넷 연결을 확인하고 다시 시도해 주세요.\n서버 주소: " + server(this)); s.setTextSize(15); s.setTextColor(0xFF5A6478); s.setGravity(Gravity.CENTER); s.setPadding(0, (int) (10 * d), 0, (int) (22 * d));
    box.addView(t); box.addView(s);
    box.addView(btn("다시 시도", true, v -> web.loadUrl(server(this) + "#home")));
    EditText url = new EditText(this); url.setText(server(this)); url.setSingleLine(); url.setTextSize(15);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = (int) (26 * d); box.addView(url, lp);
    box.addView(btn("서버 주소 저장", false, v -> { String x = url.getText().toString().trim(); if (!x.endsWith("/")) x += "/"; if (x.startsWith("http")) { prefs(this).edit().putString("server", x).apply(); web.loadUrl(x + "#home"); } }));
    errorView = box; root.addView(box);
  }
  private TextView btn(String label, boolean primary, View.OnClickListener l) {
    TextView b = new TextView(this); b.setText(label); b.setTextSize(16); b.setTypeface(Typeface.DEFAULT_BOLD); b.setGravity(Gravity.CENTER); b.setPadding(0, (int) (14 * d), 0, (int) (14 * d));
    GradientDrawable g = new GradientDrawable(); g.setCornerRadius(14 * d); g.setColor(primary ? 0xFF2F6BFF : Color.WHITE); if (!primary) g.setStroke((int) d, 0xFFD6DAE3); b.setBackground(g);
    b.setTextColor(primary ? Color.WHITE : 0xFF141B2E); b.setOnClickListener(l);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = (int) (10 * d); b.setLayoutParams(lp); return b;
  }
  @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
