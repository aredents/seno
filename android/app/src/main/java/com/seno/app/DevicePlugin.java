package com.seno.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;

/** Kunci aplikasi (sidik jari/PIN HP) dan pintasan di ikon aplikasi. */
@CapacitorPlugin(name = "Device")
public class DevicePlugin extends Plugin {

    private static final String ADD = "com.seno.app.ADD";

    @Override
    public void load() {
        launched(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        launched(intent);
    }

    private void launched(Intent intent) {
        if (intent == null || !ADD.equals(intent.getAction())) return;
        boolean old = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        intent.setAction(Intent.ACTION_MAIN); // jangan terulang saat activity dibuat ulang
        if (!old) notifyListeners("add", new JSObject(), true);
    }

    @PluginMethod
    public void shortcut(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
            String label = call.getString("label", "Add expense");
            ShortcutInfo info = new ShortcutInfo.Builder(getContext(), "add")
                .setShortLabel(label)
                .setIcon(Icon.createWithResource(getContext(), R.drawable.ic_shortcut_add))
                .setIntent(new Intent(getContext(), MainActivity.class).setAction(ADD))
                .build();
            getContext().getSystemService(ShortcutManager.class).setDynamicShortcuts(Collections.singletonList(info));
        }
        call.resolve();
    }

    /** Sembunyikan pratinjau di daftar aplikasi terbaru (Android 13+), tangkapan layar tetap bisa. */
    @PluginMethod
    public void privacy(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getActivity().runOnUiThread(() -> getActivity().setRecentsScreenshotEnabled(!on));
        }
        call.resolve();
    }

    private static void answer(PluginCall call, boolean ok, boolean none) {
        JSObject response = new JSObject();
        response.put("ok", ok);
        response.put("none", none);
        call.resolve(response);
    }

    @SuppressWarnings("deprecation")
    @PluginMethod
    public void unlock(PluginCall call) {
        KeyguardManager keyguard = getContext().getSystemService(KeyguardManager.class);
        if (!keyguard.isDeviceSecure()) {
            answer(call, false, true);
            return;
        }
        String title = call.getString("title", "Seno");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            startActivityForResult(call, keyguard.createConfirmDeviceCredentialIntent(title, null), "confirmed");
            return;
        }
        getActivity().runOnUiThread(() -> {
            BiometricPrompt.Builder builder = new BiometricPrompt.Builder(getActivity()).setTitle(title);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else {
                builder.setDeviceCredentialAllowed(true);
            }
            builder.build().authenticate(new CancellationSignal(), getActivity().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    answer(call, true, false);
                }

                @Override
                public void onAuthenticationError(int code, CharSequence message) {
                    answer(call, false, false);
                }
            });
        });
    }

    @ActivityCallback
    private void confirmed(PluginCall call, ActivityResult result) {
        if (call != null) answer(call, result.getResultCode() == Activity.RESULT_OK, false);
    }
}
