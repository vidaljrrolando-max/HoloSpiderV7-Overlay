package com.cyber.holospider;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {

    private TextView statusView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#050A16"));
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(36), dp(20), dp(24));

        TextView title = new TextView(this);
        title.setText("LYLA // APEX SPYDER v7");
        title.setTextColor(Color.parseColor("#7DD3FC"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        title.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("MK-VIII Long-Leg Holo Battle Mecha\nSystem-Wide Android Screen Overlay");
        sub.setTextColor(Color.parseColor("#F59E0B"));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        sub.setTypeface(Typeface.MONOSPACE);
        sub.setPadding(0, dp(4), 0, dp(18));
        root.addView(sub);

        statusView = new TextView(this);
        statusView.setTypeface(Typeface.MONOSPACE);
        statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        statusView.setTextColor(Color.parseColor("#E0F2FE"));
        statusView.setPadding(dp(14), dp(14), dp(14), dp(14));
        statusView.setBackground(makeBox("#0B162C", "#38BDF8"));
        LinearLayout.LayoutParams statusLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        statusLp.bottomMargin = dp(18);
        root.addView(statusView, statusLp);

        root.addView(makeButton("1. GRANT OVERLAY PERMISSION", "#0E7490", "#38BDF8", v -> openOverlaySettings()));
        root.addView(makeButton("2. START SPIDER OVERLAY", "#0369A1", "#F59E0B", v -> startSpiderOverlay()));
        root.addView(makeButton("3. STOP OVERLAY", "#7F1D1D", "#FF1E56", v -> stopSpiderOverlay()));

        TextView ctrlLabel = new TextView(this);
        ctrlLabel.setText("\nQUICK MECHA COMMANDS (OR USE NOTIFICATION BAR):");
        ctrlLabel.setTextColor(Color.parseColor("#94A3B8"));
        ctrlLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        ctrlLabel.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        ctrlLabel.setPadding(0, dp(10), 0, dp(10));
        root.addView(ctrlLabel);

        root.addView(makeButton("POUNCE & DEVOUR", "#1E293B", "#38BDF8", v -> sendCmd("POUNCE")));
        root.addView(makeButton("FIRE TURRET & LASERS", "#1E293B", "#F59E0B", v -> sendCmd("FIRE")));
        root.addView(makeButton("TRIGGER HOLO GLITCH", "#1E293B", "#FF1E56", v -> sendCmd("GLITCH")));
        root.addView(makeButton("SHOW / HIDE HUD BOX", "#1E293B", "#38BDF8", v -> sendCmd("TOGGLE_HUD")));
        root.addView(makeButton("TOGGLE TOUCH / PASS-THROUGH", "#1E293B", "#F59E0B", v -> sendCmd("TOGGLE_TOUCH")));

        scroll.addView(root);
        setContentView(scroll);

        requestNotifIfNeeded();
        refreshStatus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshStatus();
    }

    private void requestNotifIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
            }
        }
    }

    private void refreshStatus() {
        boolean canOverlay = Settings.canDrawOverlays(this);
        boolean notifOk = Build.VERSION.SDK_INT < 33 ||
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;

        statusView.setText(
                "OVERLAY PERMISSION : " + (canOverlay ? "GRANTED [OK]" : "REQUIRED [TAP STEP 1]") + "\n" +
                "NOTIFICATION ACCESS: " + (notifOk ? "GRANTED [OK]" : "OPTIONAL [TAP ALLOW]") + "\n\n" +
                "NOTE: Pass-Through mode is ON by default para\n" +
                "hindi makaharang sa ibang apps mo.\n" +
                "Gamitin ang Notification controls para sa\n" +
                "POUNCE / FIRE / TOUCH kahit nasa ibang app!"
        );
    }

    private void openOverlaySettings() {
        if (Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Overlay permission is already granted!", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getPackageName())
        );
        startActivity(intent);
    }

    private void startSpiderOverlay() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Grant 'Display over other apps' first!", Toast.LENGTH_LONG).show();
            openOverlaySettings();
            return;
        }
        Intent serviceIntent = new Intent(this, SpiderOverlayService.class);
        startForegroundService(serviceIntent);
        Toast.makeText(this, "HoloSpider v7 Overlay Active!", Toast.LENGTH_SHORT).show();
    }

    private void stopSpiderOverlay() {
        stopService(new Intent(this, SpiderOverlayService.class));
        Toast.makeText(this, "HoloSpider v7 Stopped.", Toast.LENGTH_SHORT).show();
    }

    private void sendCmd(String cmd) {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Start overlay first!", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent i = new Intent(this, SpiderOverlayService.class);
        i.setAction(SpiderOverlayService.ACTION_COMMAND);
        i.putExtra(SpiderOverlayService.EXTRA_CMD, cmd);
        startForegroundService(i);
    }

    private Button makeButton(String text, String bgHex, String borderHex, android.view.View.OnClickListener listener) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setTextColor(Color.WHITE);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        btn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setAllCaps(false);
        btn.setBackground(makeBox(bgHex, borderHex));
        btn.setPadding(dp(12), dp(12), dp(12), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lp.bottomMargin = dp(10);
        btn.setLayoutParams(lp);
        btn.setOnClickListener(listener);
        return btn;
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
