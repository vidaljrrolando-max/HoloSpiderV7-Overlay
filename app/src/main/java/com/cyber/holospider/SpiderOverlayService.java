package com.cyber.holospider;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class SpiderOverlayService extends Service implements SensorEventListener {

    public static volatile boolean isRunning = false;

    public static final String ACTION_COMMAND = "com.cyber.holospider.ACTION_COMMAND";
    public static final String ACTION_APPLY_SETTINGS = "com.cyber.holospider.ACTION_APPLY_SETTINGS";
    public static final String EXTRA_CMD = "cmd";

    private static final String CHANNEL_ID = "holo_spider_overlay_channel";
    private static final int NOTIF_ID = 7007;

    private SpiderConfig cfg;
    private WindowManager windowManager;
    private WindowManager.LayoutParams overlayParams;
    private WebView webView;

    private LinearLayout orbContainer;
    private LinearLayout orbMenu;
    private TextView orbButton;
    private Button orbTouchBtn;
    private WindowManager.LayoutParams orbParams;
    private boolean orbMenuOpen = false;

    private SensorManager sensorManager;
    private Sensor accelerometer;
    private Vibrator vibrator;
    private long lastShakeAt = 0L;

    private boolean pageLoaded = false;
    private boolean touchEnabled = false;
    private boolean screenOff = false;
    private String lastPushedTargetsJson = "";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable targetSyncRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isRunning) return;
            if (!screenOff && pageLoaded && webView != null) {
                String json = SpiderAccessibilityService.isConnected
                        ? SpiderAccessibilityService.latestTargetsJson
                        : "[]";
                if (json == null || json.isEmpty()) json = "[]";
                if (!json.equals(lastPushedTargetsJson)) {
                    lastPushedTargetsJson = json;
                    webView.evaluateJavascript(
                            "if (window.updateAndroidTargets) window.updateAndroidTargets(" + json + ");",
                            null
                    );
                }
            }
            handler.postDelayed(this, 1200);
        }
    };

    private final BroadcastReceiver systemReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null || intent.getAction() == null) return;
            String action = intent.getAction();
            if (Intent.ACTION_SCREEN_OFF.equals(action)) {
                screenOff = true;
                updateSensorRegistration();
                if (webView != null) {
                    runJsCommand("PAUSE");
                    webView.onPause();
                }
            } else if (Intent.ACTION_SCREEN_ON.equals(action)) {
                screenOff = false;
                if (webView != null) {
                    webView.onResume();
                    runJsCommand("RESUME");
                }
                updateSensorRegistration();
            } else if (Intent.ACTION_POWER_CONNECTED.equals(action)) {
                if (cfg != null && cfg.chargeOverdriveEnabled && !screenOff) {
                    runJsCommand("OVERDRIVE");
                    triggerHaptic(55);
                    Toast.makeText(context, "Charger Connected: OVERDRIVE!", Toast.LENGTH_SHORT).show();
                }
            }
        }
    };

    public class SpiderJsBridge {
        @JavascriptInterface
        public void vibrate(int ms) {
            triggerHaptic(ms);
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        cfg = SpiderConfig.load(this);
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

        isRunning = true;
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        sensorManager = (SensorManager) getSystemService(SENSOR_SERVICE);
        if (sensorManager != null) {
            accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        }

        setupOverlayWebView();
        setupFloatingOrb();
        registerSystemBroadcasts();
        updateSensorRegistration();
        handler.postDelayed(targetSyncRunnable, 1200);
    }

    private void registerSystemBroadcasts() {
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_POWER_CONNECTED);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(systemReceiver, filter, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(systemReceiver, filter);
        }
    }

    private void updateSensorRegistration() {
        if (sensorManager == null || accelerometer == null) return;
        sensorManager.unregisterListener(this);
        if (!screenOff && cfg != null && cfg.shakeEnabled) {
            sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI);
        }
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
        ws.setMediaPlaybackRequiresUserGesture(false);

        webView.addJavascriptInterface(new SpiderJsBridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                applyConfigToWebView();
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

    private void setupFloatingOrb() {
        orbContainer = new LinearLayout(this);
        orbContainer.setOrientation(LinearLayout.VERTICAL);
        orbContainer.setGravity(Gravity.END);

        orbButton = new TextView(this);
        orbButton.setText("◈");
        orbButton.setTextColor(Color.parseColor("#7DD3FC"));
        orbButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        orbButton.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        orbButton.setGravity(Gravity.CENTER);
        orbButton.setBackground(makeCircle("#CC071224", "#38BDF8"));

        int orbSize = dp(42);
        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(orbSize, orbSize);
        orbContainer.addView(orbButton, btnLp);

        orbMenu = new LinearLayout(this);
        orbMenu.setOrientation(LinearLayout.VERTICAL);
        orbMenu.setPadding(dp(6), dp(6), dp(6), dp(6));
        orbMenu.setBackground(makeBox("#E6060E1F", "#38BDF8"));
        orbMenu.setVisibility(View.GONE);
        LinearLayout.LayoutParams menuLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        menuLp.topMargin = dp(6);

        orbMenu.addView(makeOrbMenuBtn("POUNCE", "#38BDF8", v -> {
            runJsCommand("POUNCE");
            closeOrbMenu();
        }));
        orbMenu.addView(makeOrbMenuBtn("FIRE", "#F59E0B", v -> {
            runJsCommand("FIRE");
            closeOrbMenu();
        }));
        orbMenu.addView(makeOrbMenuBtn("GLITCH", "#FF1E56", v -> {
            runJsCommand("GLITCH");
            closeOrbMenu();
        }));
        orbTouchBtn = makeOrbMenuBtn("TOUCH:OFF", "#38BDF8", v -> {
            toggleTouchMode();
            closeOrbMenu();
        });
        orbMenu.addView(orbTouchBtn);
        orbMenu.addView(makeOrbMenuBtn("HUD", "#7DD3FC", v -> {
            runJsCommand("TOGGLE_HUD");
            closeOrbMenu();
        }));
        orbMenu.addView(makeOrbMenuBtn("SETTINGS", "#94A3B8", v -> {
            closeOrbMenu();
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        }));

        orbContainer.addView(orbMenu, menuLp);

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int startX = cfg.orbX >= 0 ? cfg.orbX : (dm.widthPixels - dp(54));
        int startY = cfg.orbY >= 0 ? cfg.orbY : (dm.heightPixels / 3);

        orbParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        orbParams.gravity = Gravity.TOP | Gravity.START;
        orbParams.x = startX;
        orbParams.y = startY;

        orbButton.setOnTouchListener(new View.OnTouchListener() {
            private int initX, initY;
            private float touchX, touchY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        initX = orbParams.x;
                        initY = orbParams.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = Math.round(event.getRawX() - touchX);
                        int dy = Math.round(event.getRawY() - touchY);
                        if (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6)) {
                            moved = true;
                        }
                        orbParams.x = Math.max(0, initX + dx);
                        orbParams.y = Math.max(dp(24), initY + dy);
                        windowManager.updateViewLayout(orbContainer, orbParams);
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) {
                            orbMenuOpen = !orbMenuOpen;
                            orbMenu.setVisibility(orbMenuOpen ? View.VISIBLE : View.GONE);
                        } else {
                            SpiderConfig.saveOrbPos(SpiderOverlayService.this, orbParams.x, orbParams.y);
                        }
                        return true;
                }
                return false;
            }
        });

        orbContainer.setVisibility(cfg.orbEnabled ? View.VISIBLE : View.GONE);
        windowManager.addView(orbContainer, orbParams);
    }

    private void closeOrbMenu() {
        orbMenuOpen = false;
        if (orbMenu != null) orbMenu.setVisibility(View.GONE);
    }

    private Button makeOrbMenuBtn(String label, String borderHex, View.OnClickListener listener) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
        b.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        b.setAllCaps(false);
        b.setBackground(makeBox("#0F172A", borderHex));
        b.setPadding(dp(10), dp(5), dp(10), dp(5));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(92), LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(4);
        b.setLayoutParams(lp);
        b.setOnClickListener(listener);
        return b;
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

    private void toggleTouchMode() {
        touchEnabled = !touchEnabled;
        if (windowManager != null && webView != null && overlayParams != null) {
            overlayParams.flags = buildWindowFlags();
            windowManager.updateViewLayout(webView, overlayParams);
        }
        if (orbTouchBtn != null) {
            orbTouchBtn.setText(touchEnabled ? "TOUCH:ON" : "TOUCH:OFF");
        }
        updateNotification();
        Toast.makeText(
                this,
                touchEnabled ? "Touch Mode: ON (Tap screen/spider!)" : "Pass-Through Mode: ON",
                Toast.LENGTH_SHORT
        ).show();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_APPLY_SETTINGS.equals(action)) {
                cfg = SpiderConfig.load(this);
                if (orbContainer != null) {
                    orbContainer.setVisibility(cfg.orbEnabled ? View.VISIBLE : View.GONE);
                }
                updateSensorRegistration();
                applyConfigToWebView();
            } else if (ACTION_COMMAND.equals(action)) {
                String cmd = intent.getStringExtra(EXTRA_CMD);
                if ("TOGGLE_TOUCH".equals(cmd)) {
                    toggleTouchMode();
                } else if (cmd != null) {
                    runJsCommand(cmd);
                }
            }
        }
        return START_STICKY;
    }

    private void applyConfigToWebView() {
        if (webView == null || !pageLoaded || cfg == null) return;
        webView.evaluateJavascript(
                "if (window.applyAndroidConfig) window.applyAndroidConfig(" + cfg.toJsonString() + ");",
                null
        );
    }

    private void runJsCommand(String cmd) {
        if (webView == null || !pageLoaded) return;
        String safeCmd = cmd.replace("'", "");
        webView.evaluateJavascript(
                "if (window.androidSpiderCmd) window.androidSpiderCmd('" + safeCmd + "');",
                null
        );
    }

    private void triggerHaptic(int ms) {
        if (cfg == null || !cfg.hapticsEnabled || vibrator == null || !vibrator.hasVibrator()) return;
        int clamped = Math.max(10, Math.min(240, ms));
        vibrator.vibrate(VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE));
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
        if (screenOff || cfg == null || !cfg.shakeEnabled) return;

        float gx = event.values[0] / SensorManager.GRAVITY_EARTH;
        float gy = event.values[1] / SensorManager.GRAVITY_EARTH;
        float gz = event.values[2] / SensorManager.GRAVITY_EARTH;
        double gForce = Math.sqrt(gx * gx + gy * gy + gz * gz);

        long now = System.currentTimeMillis();
        if (gForce > 2.45 && (now - lastShakeAt) > 1600) {
            lastShakeAt = now;
            runJsCommand("GLITCH");
            triggerHaptic(45);
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private void createNotificationChannel() {
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "HoloSpider v8 Overlay",
                NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Controls for HoloSpider v8 screen overlay");
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(channel);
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
                ? "TOUCH MODE ON (Tap for Settings)"
                : "PASS-THROUGH MODE (Tap for Settings)";

        return new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_spider)
                .setContentTitle("LYLA // APEX SPYDER v8")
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
        if (nm != null) nm.notify(NOTIF_ID, buildNotification());
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        handler.removeCallbacks(targetSyncRunnable);
        if (sensorManager != null) sensorManager.unregisterListener(this);
        try {
            unregisterReceiver(systemReceiver);
        } catch (Exception ignored) {
        }
        if (orbContainer != null) {
            try {
                if (windowManager != null) windowManager.removeViewImmediate(orbContainer);
            } catch (Exception ignored) {
            }
            orbContainer = null;
        }
        if (webView != null) {
            try {
                if (windowManager != null) windowManager.removeViewImmediate(webView);
            } catch (Exception ignored) {
            }
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private GradientDrawable makeCircle(String bgHex, String strokeHex) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(Color.parseColor(bgHex));
        d.setStroke(dp(2), Color.parseColor(strokeHex));
        return d;
    }

    private GradientDrawable makeBox(String bgHex, String strokeHex) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(Color.parseColor(bgHex));
        d.setStroke(dp(1), Color.parseColor(strokeHex));
        d.setCornerRadius(dp(8));
        return d;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
