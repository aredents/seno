package com.seno.app;

import android.os.Bundle;
import android.view.View;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FilesPlugin.class);
        registerPlugin(NotifyPlugin.class);
        registerPlugin(DevicePlugin.class);
        registerPlugin(UpdatePlugin.class);
        super.onCreate(savedInstanceState);
        // Tanpa efek tarik Android, supaya nav dan kop tidak ikut melar.
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
        // Huruf ikut pengaturan HP, dibatasi 130% supaya nominal, keypad, dan nav tidak pecah.
        float scale = getResources().getConfiguration().fontScale;
        getBridge().getWebView().getSettings().setTextZoom(Math.round(Math.min(scale, 1.3f) * 100));
    }
}
