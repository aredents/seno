package com.seno.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Menyimpan file lewat pemilih bawaan Android (tanpa izin penyimpanan): "Simpan ke", dan folder untuk backup otomatis. */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    private byte[] pending;

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        String mime = call.getString("mime");
        String data = call.getString("data");
        if (name == null || mime == null || data == null) {
            call.reject("Empty file data");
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
            call.reject("The system closed the app", "CLOSED");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            out.write(bytes);
        } catch (Exception e) {
            call.reject("Could not save the file", e);
            return;
        }
        response.put("saved", true);
        call.resolve(response);
    }

    private static final int ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    // File lain di folder pilihan tidak boleh ikut terhapus.
    private static final String AUTO_FILE = "seno-(dev-)?auto-.*\\.json";

    /** Folder untuk backup otomatis. Izinnya disimpan, jadi tetap berlaku setelah HP dimulai ulang. */
    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
            .addFlags(ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onFolder");
    }

    @ActivityCallback
    private void onFolder(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent intent = result.getData();
        Uri tree = intent == null ? null : intent.getData();
        JSObject response = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || tree == null) {
            call.resolve(response);
            return;
        }
        try {
            resolver().takePersistableUriPermission(tree, ACCESS);
        } catch (SecurityException e) {
            call.reject("No access to the folder", e);
            return;
        }
        response.put("uri", tree.toString());
        response.put("name", nameOf(root(tree), tree.getLastPathSegment()));
        call.resolve(response);
    }

    @PluginMethod
    public void listFolder(PluginCall call) {
        try {
            JSArray names = new JSArray();
            for (String name : children(Uri.parse(call.getString("folder", ""))).keySet()) names.put(name);
            JSObject response = new JSObject();
            response.put("names", names);
            call.resolve(response);
        } catch (Exception e) {
            call.reject("Could not read the folder", e);
        }
    }

    @PluginMethod
    public void writeToFolder(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        if (name == null || text == null) {
            call.reject("Empty file data");
            return;
        }
        Uri file = null;
        try {
            Uri tree = Uri.parse(call.getString("folder", ""));
            file = DocumentsContract.createDocument(resolver(), root(tree), "application/json", name);
            if (file == null) throw new IOException("Could not create the file");
            try (OutputStream out = resolver().openOutputStream(file, "w")) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            JSObject response = new JSObject();
            response.put("name", nameOf(file, name));
            call.resolve(response);
        } catch (Exception e) {
            if (file != null) delete(file); // jangan tinggalkan backup setengah jadi
            call.reject("Could not save the file", e);
        }
    }

    @PluginMethod
    public void deleteFromFolder(PluginCall call) {
        try {
            Map<String, Uri> files = children(Uri.parse(call.getString("folder", "")));
            for (Object item : call.getArray("names", new JSArray()).toList()) {
                String name = String.valueOf(item);
                Uri file = files.get(name);
                if (file != null && name.matches(AUTO_FILE)) delete(file);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not delete old files", e);
        }
    }

    @PluginMethod
    public void releaseFolder(PluginCall call) {
        try {
            resolver().releasePersistableUriPermission(Uri.parse(call.getString("folder", "")), ACCESS);
        } catch (SecurityException ignored) {
            // izinnya memang sudah tidak ada
        }
        call.resolve();
    }

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    private static Uri root(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    /** Isi folder: nama file ke alamatnya. */
    private Map<String, Uri> children(Uri tree) throws IOException {
        Uri list = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        String[] columns = { Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME };
        try (Cursor cursor = resolver().query(list, columns, null, null, null)) {
            if (cursor == null) throw new IOException("Folder not readable");
            Map<String, Uri> found = new HashMap<>();
            while (cursor.moveToNext()) {
                found.put(cursor.getString(1), DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0)));
            }
            return found;
        }
    }

    private String nameOf(Uri document, String fallback) {
        try (Cursor cursor = resolver().query(document, new String[] { Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) return cursor.getString(0);
        } catch (Exception ignored) {
            // nama cadangan dipakai
        }
        return fallback;
    }

    private void delete(Uri file) {
        try {
            DocumentsContract.deleteDocument(resolver(), file);
        } catch (Exception ignored) {
            // dicoba lagi pada backup berikutnya
        }
    }
}
