package com.seno.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Alarm pengingat. Rencananya (jam, judul, isi) dikirim aplikasi dan disimpan di sini,
 * supaya tetap jalan saat aplikasi tertutup dan setelah HP dinyalakan ulang.
 */
public class NotifyReceiver extends BroadcastReceiver {

    private static final String REMIND = "com.seno.app.REMIND";
    private static final String PREFS = "pengingat";
    private static final String CHANNEL = "pengingat";
    private static final String[] SLOTS = { "evening", "morning", "due" };
    private static final int TEST = 9;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!REMIND.equals(intent.getAction())) {
            apply(context); // HP baru menyala, aplikasi diperbarui, atau jam diubah
            return;
        }
        String slot = intent.getStringExtra("slot");
        if ("test".equals(slot)) {
            show(context, TEST, text(context, "testTitle", "Test reminder"), text(context, "testBody", "Seno notifications are working."));
            return;
        }
        JSONObject item = plan(context).optJSONObject(slot);
        if (item == null) return;
        if ("due".equals(slot)) {
            JSONObject today = today(item);
            if (today != null) show(context, code(slot), today.optString("title"), today.optString("body"));
            schedule(context, slot, item);
            return;
        }
        String until = item.optString("until", null);
        // Alarm yang terlambat sampai bulan berikutnya tidak ditampilkan.
        if (until == null || Schedule.date(System.currentTimeMillis()).compareTo(until) <= 0) {
            show(context, code(slot), item.optString("title"), item.optString("body"));
        }
        schedule(context, slot, item);
    }

    static void save(Context context, String plan) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("plan", plan).apply();
        channel(context); // nama channel ikut bahasa aplikasi
        apply(context);
    }

    static void test(Context context) {
        set(context, "test", System.currentTimeMillis() + 60_000);
    }

    private static void apply(Context context) {
        JSONObject plan = plan(context);
        for (String slot : SLOTS) schedule(context, slot, plan.optJSONObject(slot));
    }

    private static JSONObject plan(Context context) {
        String text = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("plan", "{}");
        try {
            return new JSONObject(text);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /** Teks dalam bahasa aplikasi, ikut dikirim bersama rencana. */
    private static String text(Context context, String key, String fallback) {
        JSONObject text = plan(context).optJSONObject("text");
        return text == null ? fallback : text.optString(key, fallback);
    }

    private static int code(String slot) {
        return "evening".equals(slot) ? 1 : "morning".equals(slot) ? 2 : "due".equals(slot) ? 3 : TEST;
    }

    private static PendingIntent alarm(Context context, String slot) {
        Intent intent = new Intent(context, NotifyReceiver.class).setAction(REMIND).putExtra("slot", slot);
        return PendingIntent.getBroadcast(context, code(slot), intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void schedule(Context context, String slot, JSONObject item) {
        context.getSystemService(AlarmManager.class).cancel(alarm(context, slot));
        if (item == null) return;
        long at = "due".equals(slot) ? nextDue(item)
            : Schedule.next(System.currentTimeMillis(), item.optInt("at"), item.optString("until", null));
        if (at > 0) set(context, slot, at);
    }

    /** Isi pengingat jatuh tempo hari ini; alarm yang terlambat sampai besok dilewati. */
    private static JSONObject today(JSONObject item) {
        JSONArray days = item.optJSONArray("days");
        String date = Schedule.date(System.currentTimeMillis());
        for (int i = 0; days != null && i < days.length(); i++) {
            JSONObject day = days.optJSONObject(i);
            if (date.equals(day.optString("day"))) return day;
        }
        return null;
    }

    /** Hari pengingat terdekat yang jamnya belum lewat; -1 kalau habis. */
    private static long nextDue(JSONObject item) {
        JSONArray days = item.optJSONArray("days");
        for (int i = 0; days != null && i < days.length(); i++) {
            long at = Schedule.on(days.optJSONObject(i).optString("day"), item.optInt("at"));
            if (at > System.currentTimeMillis()) return at;
        }
        return -1;
    }

    private static void set(Context context, String slot, long at) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(context, slot));
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(context, slot));
        }
    }

    /** Channel dibuat lebih awal supaya muncul di pengaturan notifikasi HP. */
    static void channel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        context.getSystemService(NotificationManager.class)
            .createNotificationChannel(new NotificationChannel(CHANNEL, text(context, "channel", "Reminders"), NotificationManager.IMPORTANCE_DEFAULT));
    }

    static boolean allowed(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        channel(context);
        return manager.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    private static void show(Context context, int id, String title, String body) {
        channel(context);
        Intent open = new Intent(context, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(context, CHANNEL)
            : new Notification.Builder(context);
        builder.setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true);
        context.getSystemService(NotificationManager.class).notify(id, builder.build());
    }
}
