package com.seno.app;

import android.Manifest;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Locale;

/** Jembatan pengingat: jadwal, izin notifikasi, dan jalan pintas ke pengaturan HP. */
@CapacitorPlugin(name = "Notify", permissions = { @Permission(alias = "notify", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class NotifyPlugin extends Plugin {

    @Override
    public void load() {
        NotifyReceiver.channel(getContext());
    }

    @PluginMethod
    public void sync(PluginCall call) {
        JSObject plan = call.getObject("plan");
        if (plan == null) {
            call.reject("Rencana pengingat kosong");
            return;
        }
        NotifyReceiver.save(getContext(), plan.toString());
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        String maker = Build.MANUFACTURER.toLowerCase(Locale.US);
        JSObject response = new JSObject();
        response.put("allowed", NotifyReceiver.allowed(getContext()));
        response.put("xiaomi", maker.equals("xiaomi") || maker.equals("redmi") || maker.equals("poco"));
        call.resolve(response);
    }

    @PluginMethod
    public void request(PluginCall call) {
        // Izin runtime baru ada sejak Android 13.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !NotifyReceiver.allowed(getContext())) {
            requestPermissionForAlias("notify", call, "answered");
        } else {
            status(call);
        }
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        status(call);
    }

    @PluginMethod
    public void test(PluginCall call) {
        NotifyReceiver.test(getContext());
        call.resolve();
    }

    @PluginMethod
    public void open(PluginCall call) {
        String target = call.getString("target", "app");
        String name = getContext().getPackageName();
        Intent app = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", name, null));
        Intent intent = app;
        if (target.equals("notifications") && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, name);
        } else if (target.equals("autostart")) {
            intent = new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
        }
        try {
            getActivity().startActivity(intent);
        } catch (Exception e) {
            getActivity().startActivity(app); // halaman khusus tidak ada di HP ini
        }
        call.resolve();
    }
}
