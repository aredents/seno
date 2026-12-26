package com.seno.app;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.Locale;

/** Hitungan waktu pengingat. Java murni supaya bisa dites tanpa Android. */
final class Schedule {

    private Schedule() {}

    /** yyyy-MM-dd, tidak ikut bahasa maupun kalender HP. */
    static String date(long time) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(time);
    }

    /** Kemunculan berikutnya jam `minutes` (menit sejak 00:00) setelah `now`; -1 kalau lewat `until`. */
    static long next(long now, int minutes, String until) {
        Calendar at = new GregorianCalendar();
        at.setTimeInMillis(now);
        at.set(Calendar.HOUR_OF_DAY, minutes / 60);
        at.set(Calendar.MINUTE, minutes % 60);
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= now) at.add(Calendar.DAY_OF_MONTH, 1);
        if (until != null && date(at.getTimeInMillis()).compareTo(until) > 0) return -1;
        return at.getTimeInMillis();
    }
}
