package com.cyber.holospider;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public class SpiderOverlayService extends Service {

    public static final String ACTION_COMMAND = "com.cyber.holospider.ACTION_COMMAND";
    public static final String EXTRA_CMD = "cmd";

    private static final String CHANNEL_ID = "holo_spider_overlay_channel";
    private static final int NOTIF_ID = 7007;

    private WindowManager windowManager;
    private WindowManager.LayoutParams overlayParams;
    private WebView webView;
    private boolean pageLoaded = false;
    private boolean touchEnabled = false;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, buildNotification());
        }

        if (!Settings.canDrawOverlays(this)) {
            stopSelf();
            return;
        }

        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        setupOverlayWebView();
    }

    private void setupOverlayWebView() {
        webView = new WebView(this);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowFileAccessFromFileURLs(true);
        ws.setAllowUniversalAccessFromFileURLs(true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
            }
        });

        overlayParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                buildWindowFlags(),
                PixelFormat.TRANSLUCENT
        );
        overlayParams.gravity = Gravity.TOP | Gravity.START;
        if (Build.VERSION.SDK_INT >= 28) {
            overlayParams.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }

        windowManager.addView(webView, overlayParams);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private int buildWindowFlags() {
        int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        if (!touchEnabled) {
            flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        }
        return flags;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_COMMAND.equals(intent.getAction())) {
            String cmd = intent.getStringExtra(EXTRA_CMD);
            if ("TOGGLE_TOUCH".equals(cmd)) {
                touchEnabled = !touchEnabled;
                if (windowManager != null && webView != null && overlayParams != null) {
                    overlayParams.flags = buildWindowFlags();
                    windowManager.updateViewLayout(webView, overlayParams);
                }
                updateNotification();
                Toast.makeText(
                        this,
                        touchEnabled ? "Touch Mode: ON (Tap spider/screen!)" : "Pass-Through Mode: ON",
                        Toast.LENGTH_SHORT
                ).show();
            } else if (cmd != null) {
                runJsCommand(cmd);
            }
        }
        return START_STICKY;
    }

    private void runJsCommand(String cmd) {
        if (webView == null || !pageLoaded) return;
        String safeCmd = cmd.replace("'", "");
        webView.evaluateJavascript(
                "if (window.androidSpiderCmd) window.androidSpiderCmd('" + safeCmd + "');",
                null
        );
    }

    private void createNotificationChannel() {
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "HoloSpider v7 Overlay",
                NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Controls for HoloSpider v7 screen overlay");
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.createNotificationChannel(channel);
        }
    }

    private PendingIntent makeCmdPendingIntent(String cmd, int reqCode) {
        Intent i = new Intent(this, SpiderOverlayService.class);
        i.setAction(ACTION_COMMAND);
        i.putExtra(EXTRA_CMD, cmd);
        return PendingIntent.getService(
                this,
                reqCode,
                i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private Notification buildNotification() {
        Intent openApp = new Intent(this, MainActivity.class);
        PendingIntent openPi = PendingIntent.getActivity(
                this,
                0,
                openApp,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String modeText = touchEnabled
                ? "Mode: TOUCH INTERACTIVE (Tap to open controls)"
                : "Mode: PASS-THROUGH (Tap to open controls)";

        return new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_spider)
                .setContentTitle("LYLA // APEX SPYDER v7 ACTIVE")
                .setContentText(modeText)
                .setContentIntent(openPi)
                .setOngoing(true)
                .addAction(new Notification.Action.Builder(
                        null, "POUNCE", makeCmdPendingIntent("POUNCE", 1)).build())
                .addAction(new Notification.Action.Builder(
                        null, "FIRE", makeCmdPendingIntent("FIRE", 2)).build())
                .addAction(new Notification.Action.Builder(
                        null, touchEnabled ? "TOUCH:ON" : "TOUCH:OFF",
                        makeCmdPendingIntent("TOGGLE_TOUCH", 3)).build())
                .build();
    }

    private void updateNotification() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.notify(NOTIF_ID, buildNotification());
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        if (webView != null) {
            try {
                if (windowManager != null) {
                    windowManager.removeViewImmediate(webView);
                }
            } catch (Exception ignored) {
            }
            webView.destroy();
            webView = null;
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
