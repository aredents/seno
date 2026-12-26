package com.seno.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;

/** Menyimpan file lewat dialog "Simpan ke" bawaan Android (tanpa izin penyimpanan). */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    private byte[] pending;

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        String mime = call.getString("mime");
        String data = call.getString("data");
        if (name == null || mime == null || data == null) {
            call.reject("Data file kosong");
            return;
        }
        pending = Base64.decode(data, Base64.DEFAULT);
        // Jangan ikut tersimpan di instance state: data besar bisa membuat aplikasi crash.
        call.getData().remove("data");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mime)
            .putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "onTarget");
    }

    @ActivityCallback
    private void onTarget(PluginCall call, ActivityResult result) {
        byte[] bytes = pending;
        pending = null;
        if (call == null) return;

        Intent intent = result.getData();
        Uri uri = intent == null ? null : intent.getData();
        JSObject response = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            response.put("saved", false);
            call.resolve(response);
            return;
        }
        if (bytes == null) {
            call.reject("Aplikasi sempat ditutup sistem, ulangi");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            out.write(bytes);
        } catch (Exception e) {
            call.reject("Gagal menyimpan file", e);
            return;
        }
        response.put("saved", true);
        call.resolve(response);
    }
}
