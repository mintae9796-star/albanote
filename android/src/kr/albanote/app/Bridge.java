package kr.albanote.app;
import android.content.Context;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import org.json.JSONArray;
import org.json.JSONObject;
/** 웹 화면에서 부르는 폰 기능: window.AlbaApp.vibrate(60), window.AlbaApp.reminders('[{id,at,title,body}]') */
final class Bridge {
  private final Context c;
  Bridge(Context c) { this.c = c.getApplicationContext(); }
  @JavascriptInterface public String version() { return "0.1"; }
  @JavascriptInterface public void vibrate(int ms) {
    try { c.getSystemService(Vibrator.class).vibrate(VibrationEffect.createOneShot(Math.max(10, Math.min(ms, 400)), VibrationEffect.DEFAULT_AMPLITUDE)); } catch (RuntimeException e) { }
  }
  /** 내 다가오는 근무 알림을 통째로 바꿈 (최대 20개). at = 알림 시각(ms) */
  @JavascriptInterface public int reminders(String json) {
    try {
      JSONArray a = new JSONArray(json); Reminder.clearAll(c); int n = 0;
      for (int i = 0; i < a.length() && n < 20; i++) { JSONObject o = a.getJSONObject(i); if (Reminder.schedule(c, o.getString("id"), o.getLong("at"), o.getString("title"), o.optString("body"), o.optString("hash", "#home"))) n++; }
      return n;
    } catch (Exception e) { return -1; }
  }
  @JavascriptInterface public void testNotify() { Reminder.show(c, "test", "알바노트 알림 시험", "근무 전에 이렇게 알려 드려요", "#home"); }
}
