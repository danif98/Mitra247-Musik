package com.musik.tools;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Personal edition only. Keeps the app alive while the YouTube convert queue runs: a foreground
 * service plus a partial wake lock. Without it Android freezes the app soon after the screen turns
 * off and the queue stops after the video that was running.
 */
public class ConvertService extends Service {

    private static final String CHANNEL_ID = "convert";
    private static final int NOTIFICATION_ID = 4102;
    /** Safety net: the lock is released by itself if the app forgets to stop the service. */
    private static final long WAKE_LOCK_MAX_MS = 3L * 60 * 60 * 1000;

    private static boolean running = false;
    private PowerManager.WakeLock wakeLock;

    /** Start (or keep) the service. Must be called while the app is visible. */
    static void start(Context context) {
        if (running) return;
        try {
            ContextCompat.startForegroundService(context, new Intent(context, ConvertService.class));
        } catch (RuntimeException e) {
            // Android refuses to start a foreground service from the background: nothing to do.
        }
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, ConvertService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannel();
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent content = open == null
            ? null
            : PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Mengonversi antrean YouTube")
            .setContentText("Antrean tetap berjalan saat layar mati.")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(content)
            .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(NOTIFICATION_ID, n);
            }
        } catch (RuntimeException e) {
            stopSelf();
            return START_NOT_STICKY;
        }
        running = true;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            if (wakeLock == null) wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "musik:convert");
            if (!wakeLock.isHeld()) wakeLock.acquire(WAKE_LOCK_MAX_MS);
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Konversi YouTube", NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).createNotificationChannel(ch);
    }
}
