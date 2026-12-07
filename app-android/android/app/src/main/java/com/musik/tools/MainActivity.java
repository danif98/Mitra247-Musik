package com.musik.tools;

import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;

public class MainActivity extends BridgeActivity {

    /** Two back presses within this time close the app. */
    private static final long EXIT_WINDOW_MS = 2000;
    private long lastBackAt = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins written in this app must be registered before super.onCreate().
        registerPlugin(MusikNativePlugin.class);
        registerPlugin(MusikAuthPlugin.class);
        for (Class<? extends Plugin> plugin : EditionHooks.extraPlugins()) registerPlugin(plugin);
        super.onCreate(savedInstanceState);
        EditionHooks.onCreateIntent(getIntent());
        installBackHandler();
    }

    /**
     * Back goes to the previous screen of the app (the web app decides, see app-pwa/src/back.ts).
     * With nothing left to go back to, the first press shows a hint and the second one closes the app.
     */
    private void installBackHandler() {
        // Added after Capacitor's own callback, so this one runs first.
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        if (getBridge() == null || getBridge().getWebView() == null) {
                            finish();
                            return;
                        }
                        getBridge()
                            .getWebView()
                            .evaluateJavascript(
                                "(function(){try{return window.__musikBack?window.__musikBack():false}catch(e){return false}})()",
                                value -> {
                                    if ("true".equals(value)) return;
                                    long now = SystemClock.elapsedRealtime();
                                    if (now - lastBackAt <= EXIT_WINDOW_MS) {
                                        finish();
                                    } else {
                                        lastBackAt = now;
                                        Toast.makeText(
                                                MainActivity.this,
                                                "Tekan sekali lagi untuk keluar",
                                                Toast.LENGTH_SHORT
                                            )
                                            .show();
                                    }
                                }
                            );
                    }
                }
            );
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        EditionHooks.onNewIntent(intent);
    }
}
