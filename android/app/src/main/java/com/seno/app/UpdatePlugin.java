package com.seno.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Mengunduh APK rilis dari GitHub, mencocokkan sha256, lalu membuka pemasang Android. */
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {

    private static final long MAX_BYTES = 200L * 1024 * 1024;
    private final AtomicBoolean busy = new AtomicBoolean();

    private static final class Failure extends Exception {
        Failure(String code) {
            super(code);
        }
    }

    @Override
    public void load() {
        // Sisa unduhan: file setengah jadi, dan APK versi yang sudah terpasang.
        File[] files = folder().listFiles();
        if (files == null) return;
        String installed = "seno-" + installedVersion() + ".apk";
        for (File file : files) {
            if (file.getName().endsWith(".part") || file.getName().equals(installed)) file.delete();
        }
    }

    @PluginMethod
    public void install(PluginCall call) {
        String repo = call.getString("repo", "");
        String version = call.getString("version", "");
        // Alamat disusun di sini dari dua nilai yang bentuknya sudah diperiksa.
        if (!repo.matches("[\\w.-]+/[\\w.-]+") || !version.matches("\\d+\\.\\d+\\.\\d+")) {
            call.reject("Bad request", "FAILED");
            return;
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("Already downloading", "BUSY");
            return;
        }
        new Thread(() -> {
            try {
                String name = "seno-" + version + ".apk";
                String url = "https://github.com/" + repo + "/releases/download/v" + version + "/" + name;
                File apk = fetch(url, name);
                check(apk, version);
                JSObject response = new JSObject();
                response.put("status", open(apk));
                call.resolve(response);
            } catch (Failure e) {
                call.reject(e.getMessage(), e.getMessage());
            } catch (IOException e) {
                call.reject("Download failed", "DOWNLOAD", e);
            } catch (Exception e) {
                call.reject("Update failed", "FAILED", e);
            } finally {
                busy.set(false);
            }
        }).start();
    }

    private File folder() {
        return new File(getContext().getCacheDir(), "update");
    }

    private String installedVersion() {
        try {
            return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    private static InputStream download(HttpURLConnection connection) throws IOException {
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(30_000);
        if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + connection.getResponseCode());
        return connection.getInputStream();
    }

    /** File .sha256 buatan sha256sum: 64 heksadesimal, dua spasi, nama file. */
    private static String expected(String url, String name) throws IOException, Failure {
        HttpURLConnection connection = (HttpURLConnection) new URL(url + ".sha256").openConnection();
        try (InputStream in = download(connection)) {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            byte[] buffer = new byte[512];
            for (int n; (n = in.read(buffer)) != -1 && text.size() < 1024; ) text.write(buffer, 0, n);
            Matcher line = Pattern.compile("^([0-9a-fA-F]{64}) [ *]" + Pattern.quote(name)).matcher(text.toString("UTF-8"));
            if (!line.find()) throw new Failure("CHECKSUM");
            return line.group(1).toLowerCase(java.util.Locale.ROOT);
        } finally {
            connection.disconnect();
        }
    }

    private static String hex(MessageDigest digest) {
        StringBuilder out = new StringBuilder();
        for (byte b : digest.digest()) out.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
        return out.toString();
    }

    private static String sha256(File file) throws IOException, NoSuchAlgorithmException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[64 * 1024];
            for (int n; (n = in.read(buffer)) != -1; ) digest.update(buffer, 0, n);
        }
        return hex(digest);
    }

    private File fetch(String url, String name) throws IOException, NoSuchAlgorithmException, Failure {
        String want = expected(url, name);
        File dir = folder();
        File apk = new File(dir, name);
        // Sudah pernah diunduh utuh, misalnya sebelum izin memasang diberikan.
        if (apk.isFile() && sha256(apk).equals(want)) return apk;

        File[] old = dir.listFiles();
        if (old != null) for (File file : old) file.delete();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Failure("FAILED");

        File part = new File(dir, name + ".part");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try (InputStream in = download(connection); OutputStream out = new FileOutputStream(part)) {
            long total = connection.getContentLength();
            long done = 0;
            int shown = -1;
            byte[] buffer = new byte[64 * 1024];
            for (int n; (n = in.read(buffer)) != -1; ) {
                done += n;
                if (done > MAX_BYTES) throw new Failure("FAILED");
                digest.update(buffer, 0, n);
                out.write(buffer, 0, n);
                int percent = total > 0 ? (int) Math.min(100, done * 100 / total) : 0;
                if (percent != shown) {
                    shown = percent;
                    JSObject progress = new JSObject();
                    progress.put("percent", percent);
                    notifyListeners("progress", progress);
                }
            }
        } finally {
            connection.disconnect();
        }
        if (!hex(digest).equals(want)) {
            part.delete();
            throw new Failure("CHECKSUM");
        }
        if (!part.renameTo(apk)) throw new Failure("FAILED");
        return apk;
    }

    /**
     * Isi APK harus Seno dengan versi yang diminta. Tanda tangannya diperiksa Android saat memasang:
     * APK dengan kunci lain ditolak. Seno Dev (.dev) memasang rilis Seno, untuk menguji alurnya.
     */
    private void check(File apk, String version) throws Failure {
        String own = getContext().getPackageName();
        String wanted = own.endsWith(".dev") ? own.substring(0, own.length() - 4) : own;
        PackageInfo info = getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
        if (info == null || !wanted.equals(info.packageName) || !version.equals(info.versionName)) {
            apk.delete();
            throw new Failure("PACKAGE");
        }
    }

    /** "permission": pengguna diarahkan mengizinkan dulu. "installer": pemasang Android dibuka. */
    private String open(File apk) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getContext().getPackageManager().canRequestPackageInstalls()) {
            getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())));
            return "permission";
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
        getActivity().startActivity(new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        return "installer";
    }
}
