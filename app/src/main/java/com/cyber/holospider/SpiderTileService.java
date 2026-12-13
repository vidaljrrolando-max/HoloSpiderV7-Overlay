package com.cyber.holospider;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

public class SpiderTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        updateTileState(SpiderOverlayService.isRunning);
    }

    @Override
    public void onClick() {
        super.onClick();
        if (SpiderOverlayService.isRunning) {
            stopService(new Intent(this, SpiderOverlayService.class));
            updateTileState(false);
        } else {
            if (Settings.canDrawOverlays(this)) {
                startForegroundService(new Intent(this, SpiderOverlayService.class));
                updateTileState(true);
            } else {
                Intent i = new Intent(this, MainActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (Build.VERSION.SDK_INT >= 34) {
                    PendingIntent pi = PendingIntent.getActivity(
                            this,
                            200,
                            i,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    );
                    startActivityAndCollapse(pi);
                } else {
                    startActivityAndCollapse(i);
                }
            }
        }
    }

    private void updateTileState(boolean active) {
        Tile tile = getQsTile();
        if (tile == null) return;
        tile.setState(active ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        if (Build.VERSION.SDK_INT >= 29) {
            tile.setSubtitle(active ? "ACTIVE" : "OFF");
        }
        tile.updateTile();
    }
}
