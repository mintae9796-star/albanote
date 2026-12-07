package kr.albanote.app;
import android.app.*;
import android.content.*;
import org.json.JSONArray;
import org.json.JSONObject;
/** 근무 전 알림: AlarmManager 로 예약 → 시간이 되면 알림. 예약 목록은 저장해 두고 폰을 다시 켜면 되살림 */
public class Reminder extends BroadcastReceiver {
  static final String CH = "shift";
  static boolean schedule(Context c, String id, long at, String title, String body, String hash) {
    if (at < System.currentTimeMillis() + 30000) return false;
    try {
      JSONArray all = saved(c); all.put(new JSONObject().put("id", id).put("at", at).put("title", title).put("body", body).put("hash", hash));
      MainActivity.prefs(c).edit().putString("reminders", all.toString()).apply();
      c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, id, title, body, hash));
      return true;
    } catch (Exception e) { return false; }
  }
  static JSONArray saved(Context c) { try { return new JSONArray(MainActivity.prefs(c).getString("reminders", "[]")); } catch (Exception e) { return new JSONArray(); } }
  static void clearAll(Context c) {
    JSONArray a = saved(c); AlarmManager am = c.getSystemService(AlarmManager.class);
    for (int i = 0; i < a.length(); i++) { try { JSONObject o = a.getJSONObject(i); am.cancel(pi(c, o.getString("id"), "", "", "")); } catch (Exception e) { } }
    MainActivity.prefs(c).edit().putString("reminders", "[]").apply();
  }
  static void restore(Context c) {
    JSONArray a = saved(c); MainActivity.prefs(c).edit().putString("reminders", "[]").apply();
    for (int i = 0; i < a.length(); i++) { try { JSONObject o = a.getJSONObject(i); schedule(c, o.getString("id"), o.getLong("at"), o.getString("title"), o.optString("body"), o.optString("hash", "#home")); } catch (Exception e) { } }
  }
  private static PendingIntent pi(Context c, String id, String title, String body, String hash) {
    Intent i = new Intent(c, Reminder.class).setAction("kr.albanote.REMIND." + id).putExtra("id", id).putExtra("title", title).putExtra("body", body).putExtra("hash", hash);
    return PendingIntent.getBroadcast(c, id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  @Override public void onReceive(Context c, Intent i) { show(c, i.getStringExtra("id"), i.getStringExtra("title"), i.getStringExtra("body"), i.getStringExtra("hash")); }
  static void show(Context c, String id, String title, String body, String hash) {
    NotificationManager nm = c.getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel(CH, "근무 알림", NotificationManager.IMPORTANCE_DEFAULT));
    Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("hash", hash == null ? "#home" : hash);
    PendingIntent tap = PendingIntent.getActivity(c, String.valueOf(id).hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(c, CH).setSmallIcon(android.R.drawable.ic_popup_reminder).setContentTitle(title).setContentText(body)
      .setStyle(new Notification.BigTextStyle().bigText(body)).setColor(0xFF2F6BFF).setAutoCancel(true).setContentIntent(tap).build();
    try { nm.notify(String.valueOf(id).hashCode(), n); } catch (SecurityException e) { }
  }
}
