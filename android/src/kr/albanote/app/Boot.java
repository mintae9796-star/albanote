package kr.albanote.app;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
/** 폰을 다시 켜면 근무 알림 예약을 되살림 */
public class Boot extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) { if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())) Reminder.restore(c); }
}
