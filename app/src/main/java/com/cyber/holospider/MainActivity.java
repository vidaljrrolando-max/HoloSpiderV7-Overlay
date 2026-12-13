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
import android.view.View;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {

    private SpiderConfig cfg;
    private TextView statusView;
    private TextView scaleLabel;
    private TextView opacityLabel;

    private final String[] skinIds = {"LYLA", "SPIDER2099", "SYMBIOTE", "OVERLORD", "GHOST"};
    private final String[] skinNames = {"LYLA CYAN", "2099 CRIMSON", "SYMBIOTE", "OVERLORD", "GHOST"};
    private final Button[] skinButtons = new Button[5];

    private final String[] aggNames = {"CHILL", "NORMAL", "HYPER"};
    private final Button[] aggButtons = new Button[3];

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        cfg = SpiderConfig.load(this);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#050A16"));
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18), dp(32), dp(18), dp(28));

        TextView title = new TextView(this);
        title.setText("LYLA // APEX SPYDER v8");
        title.setTextColor(Color.parseColor("#7DD3FC"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        title.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Ultimate Android Overlay Mecha Edition");
        sub.setTextColor(Color.parseColor("#F59E0B"));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        sub.setTypeface(Typeface.MONOSPACE);
        sub.setPadding(0, dp(3), 0, dp(14));
        root.addView(sub);

        statusView = new TextView(this);
        statusView.setTypeface(Typeface.MONOSPACE);
        statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        statusView.setTextColor(Color.parseColor("#E0F2FE"));
        statusView.setPadding(dp(12), dp(12), dp(12), dp(12));
        statusView.setBackground(makeBox("#0B162C", "#38BDF8"));
        LinearLayout.LayoutParams statusLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        statusLp.bottomMargin = dp(14);
        root.addView(statusView, statusLp);

        // Main Activation Buttons
        root.addView(makeButton("1. GRANT OVERLAY PERMISSION", "#0E7490", "#38BDF8", v -> openOverlaySettings()));
        root.addView(makeButton("2. START HOLOSPIDER v8", "#0369A1", "#F59E0B", v -> startSpiderOverlay()));
        root.addView(makeButton("3. STOP OVERLAY", "#7F1D1D", "#FF1E56", v -> stopSpiderOverlay()));
        root.addView(makeButton("ENABLE SCREEN SCANNER (ACCESSIBILITY - OPTIONAL)", "#172554", "#38BDF8", v -> openAccessibilitySettings()));

        // Skin Selector
        root.addView(makeSectionTitle("MECHA ARMOR SKIN"));
        HorizontalScrollView skinScroll = new HorizontalScrollView(this);
        skinScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout skinRow = new LinearLayout(this);
        skinRow.setOrientation(LinearLayout.HORIZONTAL);
        for (int i = 0; i < skinIds.length; i++) {
            final int idx = i;
            Button b = new Button(this);
            b.setText(skinNames[i]);
            b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            b.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            b.setTextColor(Color.WHITE);
            b.setAllCaps(false);
            b.setPadding(dp(12), dp(8), dp(12), dp(8));
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            blp.rightMargin = dp(8);
            b.setLayoutParams(blp);
            b.setOnClickListener(v -> {
                cfg.skin = skinIds[idx];
                saveAndApply();
                refreshChips();
            });
            skinButtons[i] = b;
            skinRow.addView(b);
        }
        skinScroll.addView(skinRow);
        LinearLayout.LayoutParams sScrollLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        sScrollLp.bottomMargin = dp(12);
        root.addView(skinScroll, sScrollLp);

        // Size & Opacity Sliders
        root.addView(makeSectionTitle("SIZE, TRANSPARENCY & AGGRESSION"));

        scaleLabel = makeSliderLabel("SPIDER SIZE: " + cfg.scalePct + "%");
        root.addView(scaleLabel);
        SeekBar scaleSeek = new SeekBar(this);
        scaleSeek.setMax(80); // 55..135
        scaleSeek.setProgress(Math.max(0, Math.min(80, cfg.scalePct - 55)));
        scaleSeek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar sb, int p, boolean fromUser) {
                cfg.scalePct = 55 + p;
                scaleLabel.setText("SPIDER SIZE: " + cfg.scalePct + "%");
                if (fromUser) saveAndApply();
            }
            @Override public void onStartTrackingTouch(SeekBar sb) {}
            @Override public void onStopTrackingTouch(SeekBar sb) {}
        });
        root.addView(scaleSeek);

        opacityLabel = makeSliderLabel("OPACITY / CLARITY: " + cfg.opacityPct + "%");
        root.addView(opacityLabel);
        SeekBar opacitySeek = new SeekBar(this);
        opacitySeek.setMax(65); // 35..100
        opacitySeek.setProgress(Math.max(0, Math.min(65, cfg.opacityPct - 35)));
        opacitySeek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar sb, int p, boolean fromUser) {
                cfg.opacityPct = 35 + p;
                opacityLabel.setText("OPACITY / CLARITY: " + cfg.opacityPct + "%");
                if (fromUser) saveAndApply();
            }
            @Override public void onStartTrackingTouch(SeekBar sb) {}
            @Override public void onStopTrackingTouch(SeekBar sb) {}
        });
        root.addView(opacitySeek);

        LinearLayout aggRow = new LinearLayout(this);
        aggRow.setOrientation(LinearLayout.HORIZONTAL);
        aggRow.setPadding(0, dp(10), 0, dp(12));
        for (int i = 0; i < 3; i++) {
            final int level = i;
            Button b = new Button(this);
            b.setText(aggNames[i]);
            b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            b.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            b.setTextColor(Color.WHITE);
            b.setPadding(dp(8), dp(8), dp(8), dp(8));
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            if (i < 2) blp.rightMargin = dp(8);
            b.setLayoutParams(blp);
            b.setOnClickListener(v -> {
                cfg.aggression = level;
                saveAndApply();
                refreshChips();
            });
            aggButtons[i] = b;
            aggRow.addView(b);
        }
        root.addView(aggRow);

        // Feature Toggles
        root.addView(makeSectionTitle("SYSTEMS, AUDIO & HARDWARE SENSORS"));
        LinearLayout switchBox = new LinearLayout(this);
        switchBox.setOrientation(LinearLayout.VERTICAL);
        switchBox.setPadding(dp(12), dp(8), dp(12), dp(8));
        switchBox.setBackground(makeBox("#091326", "#1E3A5F"));
        LinearLayout.LayoutParams swLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        swLp.bottomMargin = dp(14);

        switchBox.addView(makeSwitch("Cyber Sound Effects (Synth)", cfg.soundEnabled, checked -> {
            cfg.soundEnabled = checked;
            saveAndApply();
        }));
        switchBox.addView(makeSwitch("Phone Haptic Vibration", cfg.hapticsEnabled, checked -> {
            cfg.hapticsEnabled = checked;
            saveAndApply();
        }));
        switchBox.addView(makeSwitch("Floating Mini Cyber-Orb", cfg.orbEnabled, checked -> {
            cfg.orbEnabled = checked;
            saveAndApply();
        }));
        switchBox.addView(makeSwitch("Shake Phone to Glitch", cfg.shakeEnabled, checked -> {
            cfg.shakeEnabled = checked;
            saveAndApply();
        }));
        switchBox.addView(makeSwitch("Charger Auto-Overdrive", cfg.chargeOverdriveEnabled, checked -> {
            cfg.chargeOverdriveEnabled = checked;
            saveAndApply();
        }));
        root.addView(switchBox, swLp);

        // Quick Mecha Commands
        root.addView(makeSectionTitle("QUICK MECHA COMMANDS"));
        root.addView(makeButton("POUNCE & DEVOUR", "#1E293B", "#38BDF8", v -> sendCmd("POUNCE")));
        root.addView(makeButton("FIRE TURRET & LASERS", "#1E293B", "#F59E0B", v -> sendCmd("FIRE")));
        root.addView(makeButton("TRIGGER HOLO GLITCH", "#1E293B", "#FF1E56", v -> sendCmd("GLITCH")));
        root.addView(makeButton("SHOW / HIDE HUD BOX", "#1E293B", "#38BDF8", v -> sendCmd("TOGGLE_HUD")));
        root.addView(makeButton("TOGGLE TOUCH / PASS-THROUGH", "#1E293B", "#F59E0B", v -> sendCmd("TOGGLE_TOUCH")));

        scroll.addView(root);
        setContentView(scroll);

        requestNotifIfNeeded();
        refreshChips();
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
        boolean scanOn = SpiderAccessibilityService.isConnected;
        boolean running = SpiderOverlayService.isRunning;

        statusView.setText(
                "OVERLAY STATUS     : " + (running ? "ACTIVE [RUNNING]" : "STOPPED") + "\n" +
                "OVERLAY PERMISSION : " + (canOverlay ? "GRANTED [OK]" : "REQUIRED [TAP STEP 1]") + "\n" +
                "SCREEN SCANNER     : " + (scanOn ? "CONNECTED [REAL UI]" : "OFF [DECOY NODES]") + "\n" +
                "QUICK TILE         : Available in Swipe-Down Control Center!"
        );
    }

    private void refreshChips() {
        for (int i = 0; i < skinIds.length; i++) {
            boolean sel = skinIds[i].equals(cfg.skin);
            skinButtons[i].setBackground(makeBox(sel ? "#0369A1" : "#0F172A", sel ? "#F59E0B" : "#334155"));
        }
        for (int i = 0; i < 3; i++) {
            boolean sel = cfg.aggression == i;
            aggButtons[i].setBackground(makeBox(sel ? "#0369A1" : "#0F172A", sel ? "#38BDF8" : "#334155"));
        }
    }

    private void saveAndApply() {
        cfg.save(this);
        if (SpiderOverlayService.isRunning) {
            Intent i = new Intent(this, SpiderOverlayService.class);
            i.setAction(SpiderOverlayService.ACTION_APPLY_SETTINGS);
            startForegroundService(i);
        }
    }

    private void openOverlaySettings() {
        if (Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Overlay permission already granted!", Toast.LENGTH_SHORT).show();
            return;
        }
        startActivity(new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getPackageName())
        ));
    }

    private void openAccessibilitySettings() {
        Toast.makeText(this, "Hanapin ang 'HoloSpider v8 Screen Scanner' at i-ON (Optional).", Toast.LENGTH_LONG).show();
        startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
    }

    private void startSpiderOverlay() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Grant 'Display over other apps' first!", Toast.LENGTH_LONG).show();
            openOverlaySettings();
            return;
        }
        cfg.save(this);
        startForegroundService(new Intent(this, SpiderOverlayService.class));
        Toast.makeText(this, "HoloSpider v8 Active!", Toast.LENGTH_SHORT).show();
        statusView.postDelayed(this::refreshStatus, 250);
    }

    private void stopSpiderOverlay() {
        stopService(new Intent(this, SpiderOverlayService.class));
        Toast.makeText(this, "HoloSpider v8 Stopped.", Toast.LENGTH_SHORT).show();
        statusView.postDelayed(this::refreshStatus, 250);
    }

    private void sendCmd(String cmd) {
        if (!SpiderOverlayService.isRunning) {
            Toast.makeText(this, "Start overlay muna!", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent i = new Intent(this, SpiderOverlayService.class);
        i.setAction(SpiderOverlayService.ACTION_COMMAND);
        i.putExtra(SpiderOverlayService.EXTRA_CMD, cmd);
        startForegroundService(i);
    }

    private TextView makeSectionTitle(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(Color.parseColor("#94A3B8"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        tv.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        tv.setPadding(0, dp(8), 0, dp(8));
        return tv;
    }

    private TextView makeSliderLabel(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(Color.parseColor("#BAE6FD"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        tv.setTypeface(Typeface.MONOSPACE);
        tv.setPadding(0, dp(4), 0, dp(2));
        return tv;
    }

    private Switch makeSwitch(String label, boolean initial, android.widget.CompoundButton.OnCheckedChangeListener listener) {
        Switch sw = new Switch(this);
        sw.setText(label);
        sw.setChecked(initial);
        sw.setTextColor(Color.parseColor("#E0F2FE"));
        sw.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        sw.setTypeface(Typeface.MONOSPACE);
        sw.setPadding(0, dp(8), 0, dp(8));
        sw.setOnCheckedChangeListener(listener);
        return sw;
    }

    private Button makeButton(String text, String bgHex, String borderHex, View.OnClickListener listener) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setTextColor(Color.WHITE);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        btn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setAllCaps(false);
        btn.setBackground(makeBox(bgHex, borderHex));
        btn.setPadding(dp(12), dp(11), dp(12), dp(11));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lp.bottomMargin = dp(9);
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
