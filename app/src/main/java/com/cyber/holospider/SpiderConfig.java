package com.cyber.holospider;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONObject;

public class SpiderConfig {

    private static final String PREFS = "holo_spider_v8_prefs";

    public static final String KEY_SKIN = "skin";
    public static final String KEY_SCALE = "scale";
    public static final String KEY_OPACITY = "opacity";
    public static final String KEY_AGGRESSION = "aggression";
    public static final String KEY_SOUND = "sound";
    public static final String KEY_HAPTICS = "haptics";
    public static final String KEY_ORB = "orb";
    public static final String KEY_SHAKE = "shake";
    public static final String KEY_CHARGE = "charge_overdrive";
    public static final String KEY_ORB_X = "orb_x";
    public static final String KEY_ORB_Y = "orb_y";

    public String skin;
    public int scalePct;
    public int opacityPct;
    public int aggression;
    public boolean soundEnabled;
    public boolean hapticsEnabled;
    public boolean orbEnabled;
    public boolean shakeEnabled;
    public boolean chargeOverdriveEnabled;
    public int orbX;
    public int orbY;

    public static SpiderConfig load(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        SpiderConfig cfg = new SpiderConfig();
        cfg.skin = sp.getString(KEY_SKIN, "LYLA");
        cfg.scalePct = sp.getInt(KEY_SCALE, 90);
        cfg.opacityPct = sp.getInt(KEY_OPACITY, 95);
        cfg.aggression = sp.getInt(KEY_AGGRESSION, 1);
        cfg.soundEnabled = sp.getBoolean(KEY_SOUND, true);
        cfg.hapticsEnabled = sp.getBoolean(KEY_HAPTICS, true);
        cfg.orbEnabled = sp.getBoolean(KEY_ORB, true);
        cfg.shakeEnabled = sp.getBoolean(KEY_SHAKE, true);
        cfg.chargeOverdriveEnabled = sp.getBoolean(KEY_CHARGE, true);
        cfg.orbX = sp.getInt(KEY_ORB_X, -1);
        cfg.orbY = sp.getInt(KEY_ORB_Y, -1);
        return cfg;
    }

    public void save(Context ctx) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(KEY_SKIN, skin)
                .putInt(KEY_SCALE, scalePct)
                .putInt(KEY_OPACITY, opacityPct)
                .putInt(KEY_AGGRESSION, aggression)
                .putBoolean(KEY_SOUND, soundEnabled)
                .putBoolean(KEY_HAPTICS, hapticsEnabled)
                .putBoolean(KEY_ORB, orbEnabled)
                .putBoolean(KEY_SHAKE, shakeEnabled)
                .putBoolean(KEY_CHARGE, chargeOverdriveEnabled)
                .putInt(KEY_ORB_X, orbX)
                .putInt(KEY_ORB_Y, orbY)
                .apply();
    }

    public static void saveOrbPos(Context ctx, int x, int y) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putInt(KEY_ORB_X, x)
                .putInt(KEY_ORB_Y, y)
                .apply();
    }

    public String toJsonString() {
        try {
            JSONObject obj = new JSONObject();
            obj.put("skin", skin);
            obj.put("scale", scalePct / 100.0);
            obj.put("opacity", opacityPct / 100.0);
            obj.put("aggression", aggression);
            obj.put("sound", soundEnabled);
            obj.put("haptics", hapticsEnabled);
            return obj.toString();
        } catch (Exception e) {
            return "{}";
        }
    }
}
