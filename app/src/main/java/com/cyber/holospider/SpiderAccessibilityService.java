package com.cyber.holospider;

import android.accessibilityservice.AccessibilityService;
import android.graphics.Rect;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.List;

public class SpiderAccessibilityService extends AccessibilityService {

    public static volatile boolean isConnected = false;
    public static volatile String latestTargetsJson = "[]";

    private long lastScanAt = 0L;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        isConnected = true;
    }

    @Override
    public void onInterrupt() {
        latestTargetsJson = "[]";
    }

    @Override
    public boolean onUnbind(android.content.Intent intent) {
        isConnected = false;
        latestTargetsJson = "[]";
        return super.onUnbind(intent);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null) return;
        long now = System.currentTimeMillis();
        if (now - lastScanAt < 650) return;
        lastScanAt = now;

        CharSequence pkgCs = event.getPackageName();
        String pkg = pkgCs != null ? pkgCs.toString().toLowerCase() : "";
        if (pkg.contains("holospider") || pkg.contains("inputmethod") || pkg.contains("keyboard") || pkg.contains("gboard")) {
            return;
        }

        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;

        DisplayMetrics dm = getResources().getDisplayMetrics();
        float density = dm.density > 0 ? dm.density : 1.0f;
        int screenW = dm.widthPixels;
        int screenH = dm.heightPixels;

        List<JSONObject> targets = new ArrayList<>();
        collectTargets(root, 0, density, screenW, screenH, targets);

        JSONArray arr = new JSONArray();
        for (JSONObject obj : targets) {
            arr.put(obj);
        }
        latestTargetsJson = arr.toString();
    }

    private void collectTargets(
            AccessibilityNodeInfo node,
            int depth,
            float density,
            int screenW,
            int screenH,
            List<JSONObject> out
    ) {
        if (node == null || depth > 14 || out.size() >= 42) return;
        if (!node.isVisibleToUser()) return;
        if (node.isPassword() || node.isEditable()) return;

        CharSequence clsCs = node.getClassName();
        if (clsCs != null && clsCs.toString().contains("EditText")) return;

        String rawLabel = null;
        if (node.getText() != null && node.getText().length() > 0) {
            rawLabel = node.getText().toString().trim();
        } else if (node.getContentDescription() != null && node.getContentDescription().length() > 0) {
            rawLabel = node.getContentDescription().toString().trim();
        } else if (node.isClickable()) {
            rawLabel = "UI_BOX";
        }

        if (rawLabel != null && !rawLabel.isEmpty()) {
            Rect r = new Rect();
            node.getBoundsInScreen(r);

            int w = r.width();
            int h = r.height();
            boolean validSize = w >= (20 * density) && h >= (14 * density)
                    && w <= (screenW * 0.72f) && h <= (150 * density);
            boolean onScreen = r.left >= 0 && r.top >= (24 * density)
                    && r.right <= screenW && r.bottom <= screenH;

            if (validSize && onScreen && (node.isClickable() || rawLabel.length() <= 32)) {
                String clean = rawLabel.replaceAll("\\s+", " ");
                if (clean.length() > 18) clean = clean.substring(0, 18);
                try {
                    JSONObject obj = new JSONObject();
                    obj.put("x", Math.round(r.centerX() / density));
                    obj.put("y", Math.round(r.centerY() / density));
                    obj.put("w", Math.round(w / density));
                    obj.put("h", Math.round(h / density));
                    obj.put("label", clean);
                    out.add(obj);
                } catch (Exception ignored) {
                }
            }
        }

        int count = node.getChildCount();
        for (int i = 0; i < count; i++) {
            if (out.size() >= 42) break;
            collectTargets(node.getChild(i), depth + 1, density, screenW, screenH, out);
        }
    }
}
