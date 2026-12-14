package app.spotifit.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Android self-update: reads spotifit-release.json on the download site, compares
 * its androidVersion with the installed versionName, downloads the APK, checks
 * its sha256 and hands it to the system installer.
 *
 * The page watches the progress through updateStatus(); the download runs on a
 * background thread because the APK is a few megabytes.
 */
public class UpdateChecker {

    public static final String NAME = "SpotifitUpdater";

    private static final String TAG = "SpotifitUpdater";
    /** The download site first, then the older site as a fallback. */
    private static final String[] MANIFESTS = {
            "https://raw.githubusercontent.com/valtapp/spotifit-download/main/spotifit-release.json",
            "https://valtapp.github.io/spotifit-download/spotifit-release.json",
    };
    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final int TIMEOUT_MS = 20_000;
    private static final ExecutorService POOL = Executors.newFixedThreadPool(2);

    private static final int STATE_IDLE = 0;
    private static final int STATE_DOWNLOADING = 1;
    private static final int STATE_READY = 2;
    private static final int STATE_ERROR = 3;
    private static final int STATE_INSTALLED = 4;

    private final Activity activity;
    private final WebView webView;

    private volatile int state = STATE_IDLE;
    private volatile int percent;
    private volatile String version = "";
    private volatile String message = "";
    private volatile String apkPath = "";
    private volatile String notes = "";
    private volatile String apkUrl = "";
    private volatile String apkSum = "";

    public UpdateChecker(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    /** Installed version, so the page can show it next to the release one. */
    @JavascriptInterface
    public String currentVersion() {
        return installedVersion();
    }

    /**
     * Reads the manifest. Answers at once with a JSON string and keeps the
     * result for updateStatus().
     */
    @JavascriptInterface
    public String check() {
        JSONObject manifest;
        try {
            manifest = manifest();
        } catch (Exception error) {
            Log.w(TAG, "check failed: " + error);
            return "{\"error\":" + JSONObject.quote(describe(error)) + "}";
        }

        String latest = manifest.optString("androidVersion", manifest.optString("version"));
        String url = manifest.optString("androidUrl");
        notes = manifest.optString("notes");
        storeUrl(url, manifest.optString("androidSha256"));
        if (latest.isEmpty() || url.isEmpty()) return "{\"error\":\"no_android_release\"}";

        version = latest;
        JSONObject out = new JSONObject();
        try {
            out.put("currentVersion", installedVersion());
            out.put("version", latest);
            out.put("available", compare(latest, installedVersion()) > 0);
            out.put("notes", notes);
            out.put("state", stateName());
            out.put("percent", percent);
        } catch (Exception ignored) {
            return "{\"error\":\"check_failed\"}";
        }
        return out.toString();
    }

    /** Downloads the APK of the version found by check(), then checks its sha256. */
    @JavascriptInterface
    public void download() {
        if (state == STATE_DOWNLOADING) return;
        state = STATE_DOWNLOADING;
        percent = 0;
        message = "";
        notifyPage();
        POOL.execute(() -> runDownload());
    }

    /** Opens the Android installer on the downloaded APK. */
    @JavascriptInterface
    public void install() {
        String target = apkPath;
        if (target.isEmpty()) return;
        activity.runOnUiThread(() -> openInstaller(target));
    }

    @JavascriptInterface
    public String updateStatus() {
        JSONObject out = new JSONObject();
        try {
            out.put("state", stateName());
            out.put("percent", percent);
            out.put("version", version);
            out.put("message", message);
            out.put("notes", notes);
        } catch (Exception ignored) {
            return "{\"state\":\"error\"}";
        }
        return out.toString();
    }

    /** Called when the activity comes back from the installer. */
    public void resume() {
        if (state == STATE_READY) {
            state = STATE_INSTALLED;
            message = "";
            notifyPage();
        }
    }

    private static JSONObject manifest() throws Exception {
        Exception last = null;
        for (String address : MANIFESTS) {
            try {
                JSONObject parsed = new JSONObject(readText(address));
                if (!parsed.optString("androidUrl").isEmpty()) return parsed;
                last = new IllegalStateException("no_android_url");
            } catch (Exception error) {
                last = error;
            }
        }
        throw last == null ? new IllegalStateException("no_manifest") : last;
    }

    private void storeUrl(String url, String sum) {
        apkUrl = url;
        apkSum = sum;
    }

    private void runDownload() {
        File target = new File(activity.getCacheDir(), "spotifit-" + version + ".apk");
        try {
            if (apkUrl.isEmpty()) {
                JSONObject manifest = manifest();
                storeUrl(
                        manifest.optString("androidUrl"),
                        manifest.optString("androidSha256"));
            }
            String url = apkUrl;
            String sum = apkSum;
            if (url.isEmpty()) throw new IllegalStateException("no_android_url");

            HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Accept", APK_MIME);
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                connection.disconnect();
                throw new IllegalStateException("HTTP " + status);
            }
            int total = connection.getContentLength();
            InputStream input = connection.getInputStream();
            FileOutputStream output = new FileOutputStream(target);
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] chunk = new byte[32 * 1024];
            long done = 0;
            try {
                int read;
                while ((read = input.read(chunk)) != -1) {
                    output.write(chunk, 0, read);
                    digest.update(chunk, 0, read);
                    done += read;
                    int next = total > 0 ? (int) (done * 100 / total) : 0;
                    if (next != percent) {
                        percent = next;
                        notifyPage();
                    }
                }
            } finally {
                input.close();
                output.close();
                connection.disconnect();
            }

            if (done < 1024 * 1024) throw new IllegalStateException("incomplete_apk");
            if (!sum.isEmpty() && !sum.equalsIgnoreCase(hex(digest.digest()))) {
                // a mirrored or cached file: keep the size, refuse the install
                throw new IllegalStateException("checksum_mismatch");
            }

            apkPath = target.getAbsolutePath();
            percent = 100;
            state = STATE_READY;
        } catch (Exception error) {
            target.delete();
            Log.w(TAG, "download failed: " + error);
            message = describe(error);
            state = STATE_ERROR;
        }
        notifyPage();
    }

    private void openInstaller(String path) {
        try {
            File apk = new File(path);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(UpdateFileProvider.uriFor(activity, apk), APK_MIME);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
        } catch (Exception error) {
            Log.w(TAG, "install failed: " + error);
            message = "install_failed";
            state = STATE_ERROR;
            notifyPage();
            Toast.makeText(activity, "Spotifit: " + message, Toast.LENGTH_LONG).show();
        }
    }

    private void notifyPage() {
        if (webView == null) return;
        final String payload = updateStatus();
        webView.post(() -> webView.evaluateJavascript(
                "window.__spotifitUpdate(" + JSONObject.quote(payload) + ")", null));
    }

    private String installedVersion() {
        try {
            return activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (Exception error) {
            return "";
        }
    }

    private static int compare(String latest, String current) {
        String[] a = latest.replaceFirst("^v", "").split("\\.");
        String[] b = current.replaceFirst("^v", "").split("\\.");
        int length = Math.max(a.length, b.length);
        for (int i = 0; i < length; i++) {
            int av = i < a.length ? number(a[i]) : 0;
            int bv = i < b.length ? number(b[i]) : 0;
            if (av > bv) return 1;
            if (av < bv) return -1;
        }
        return 0;
    }

    private static int number(String value) {
        try {
            return Integer.parseInt(value.replaceAll("[^0-9].*$", ""));
        } catch (Exception ignored) {
            return 0;
        }
    }

    private String stateName() {
        switch (state) {
            case STATE_DOWNLOADING:
                return "downloading";
            case STATE_READY:
                return "ready";
            case STATE_ERROR:
                return "error";
            case STATE_INSTALLED:
                return "installed";
            default:
                return "idle";
        }
    }

    private static String describe(Exception error) {
        if (error instanceof java.net.UnknownHostException) return "offline";
        if (error instanceof java.net.SocketTimeoutException) return "timeout";
        return error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage();
    }

    private static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder();
        for (byte value : bytes) out.append(String.format("%02x", value));
        return out.toString();
    }

    private static String readText(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Cache-Control", "no-cache");
        try {
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                throw new IllegalStateException("HTTP " + connection.getResponseCode());
            }
            InputStream input = connection.getInputStream();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = input.read(chunk)) != -1) buffer.write(chunk, 0, read);
            input.close();
            return buffer.toString("UTF-8");
        } finally {
            connection.disconnect();
        }
    }
}
