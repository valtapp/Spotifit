package app.spotifit.mobile;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.io.File;
import java.lang.ref.WeakReference;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Spotifit on Android keeps itself up to date from the shared release file.
 * Failures carry the real system code, not "App not installed".
 */
public class UpdateBridge {

    public static final String NAME = "SpotifitUpdater";

    static final String RELEASE_JSON_URL =
            "https://valtapp.github.io/nartya-updates/spotifit-release.json";
    private static final String FALLBACK_JSON_URL =
            "https://valtapp.github.io/spotifit-download/spotifit-release.json";
    static final String PREFS = "spotifit_updates";
    private static final String CHANNEL_ID = "spotifit_updates";
    private static final int NOTIFICATION_ID = 7410;
    private static final String TAG = "SpotifitUpdate";
    private static final String PENDING_RESULT = "last_install_result";

    private static final ExecutorService POOL = Executors.newFixedThreadPool(2);
    private static WeakReference<UpdateBridge> ACTIVE = new WeakReference<>(null);

    private final Activity activity;
    private final WebView webView;
    private final Handler main = new Handler(Looper.getMainLooper());

    private volatile String apkUrl = "";
    private volatile String sha256 = "";
    private volatile String remoteVersion = "";

    public UpdateBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        ACTIVE = new WeakReference<>(this);
        emitPendingResult();
    }

    @JavascriptInterface
    public String installedVersion() {
        return installedVersionName();
    }

    @JavascriptInterface
    public boolean canInstall() {
        return canInstallPackages(activity);
    }

    @JavascriptInterface
    public void openInstallSettings() {
        main.post(() -> {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    activity.startActivity(new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + activity.getPackageName())));
                } else {
                    activity.startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
                }
            } catch (Exception error) {
                Log.w(TAG, "the install permission screen did not open", error);
                try {
                    activity.startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
                } catch (Exception ignored) {
                    // no settings screen: the message on the page is all we can give
                }
            }
        });
    }

    @JavascriptInterface
    public void checkForUpdate() {
        POOL.execute(this::doCheck);
    }

    @JavascriptInterface
    public void downloadAndInstall() {
        POOL.execute(this::doDownloadAndInstall);
    }

    /** Silent check, run once when the app starts. */
    void checkInBackground() {
        checkForUpdate();
    }

    private void doCheck() {
        JSONObject event = new JSONObject();
        try {
            event.put("type", "check");
            JSONObject release = readRelease();
            String version = UpdateFiles.firstNonEmpty(
                    release.optString("androidVersion"), release.optString("version"));
            String url = release.optString("androidUrl");
            if (version.isEmpty() || url.isEmpty()) {
                throw new IllegalStateException(
                        "the release file has no android version or download link");
            }
            String hash = UpdateFiles.lower(release.optString("androidSha256"));
            if (hash.isEmpty()) hash = UpdateFiles.lower(release.optString("sha256"));

            remoteVersion = version;
            apkUrl = url;
            sha256 = hash;

            String current = installedVersionName();
            event.put("available", UpdateFiles.isNewer(version, current));
            event.put("version", version);
            event.put("current", current);
            event.put("sha256", hash);
            event.put("notes", release.optString("notes"));
            event.put("error", "");
        } catch (Exception error) {
            Log.w(TAG, "update check failed", error);
            putError(event, "CHECK_FAILED", UpdateFiles.describe(error));
        }
        emit(event);
        if (event.optBoolean("available")) {
            notifyUpdate(remoteVersion);
        }
    }

    /** The common site first, then the older Android page as a fallback. */
    private JSONObject readRelease() throws Exception {
        try {
            JSONObject release = UpdateFiles.readJson(RELEASE_JSON_URL);
            if (!release.optString("androidUrl").isEmpty()) return release;
        } catch (Exception error) {
            Log.w(TAG, "the common release file did not answer", error);
        }
        return UpdateFiles.readJson(FALLBACK_JSON_URL);
    }

    private void doDownloadAndInstall() {
        try {
            if (apkUrl.isEmpty()) {
                doCheck();
            }
            if (apkUrl.isEmpty()) {
                throw new IllegalStateException("no download link from the release file");
            }

            File apk = UpdateFiles.download(
                    activity, apkUrl, remoteVersion, sha256, this::emitProgress);

            String problem = UpdateFiles.emptyOrShort(apk);
            if (problem == null) problem = UpdateFiles.hashMismatch(apk, sha256);
            if (problem != null) {
                throw new IllegalStateException(problem);
            }

            String mismatch = UpdateFiles.signatureMismatch(activity, apk);
            if (mismatch != null) {
                Log.w(TAG, mismatch);
                emitInstall(false, "SIGNATURE_MISMATCH", mismatch);
                return;
            }

            if (!canInstallPackages(activity)) {
                emitInstall(false, "INSTALL_PERMISSION_REQUIRED",
                        "Spotifit is not allowed to install apps yet. Turn on "
                                + "\"Install unknown apps\" for Spotifit, then tap Install again.");
                return;
            }

            UpdateInstaller.install(activity, apk);
            emitInstall(true, "INSTALLER_OPENED", "");
        } catch (Exception error) {
            Log.w(TAG, "update install failed", error);
            emitInstall(false, "INSTALL_FAILED", UpdateFiles.describe(error));
        }
    }

    static void deliverInstallResult(
            Context context, int status, String message, Intent confirmation) {
        String code = statusName(status);
        Log.i(TAG, "install result: " + code + " " + message);
        if (confirmation != null) {
            // the system asks the user to confirm: its final answer comes later
            try {
                context.startActivity(confirmation);
            } catch (Exception error) {
                Log.w(TAG, "the install confirmation did not open", error);
                notifyFailure(context, "CONFIRMATION_FAILED", UpdateFiles.describe(error));
            }
            return;
        }

        boolean ok = status == PackageInstaller.STATUS_SUCCESS;
        UpdateBridge active = ACTIVE.get();
        String payload = installEvent(
                ok, code, message == null ? "" : message,
                active == null ? "" : active.remoteVersion);
        if (active != null) active.emitRaw(payload);

        if (!ok) {
            savePendingResult(context, payload);
            notifyFailure(context, code, message == null ? "" : message);
        }
    }

    private void emitPendingResult() {
        SharedPreferences prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        final String pending = prefs.getString(PENDING_RESULT, null);
        if (pending == null) return;
        deliverPending(pending, 0);
    }

    /**
     * The page needs a moment before it can take the event. The saved result
     * stays in the preferences until the page really has its listener, so a
     * slow cold start does not lose the failure.
     */
    private void deliverPending(final String payload, final int attempt) {
        if (attempt > 15) return;
        main.postDelayed(() -> {
            WebView view = webView;
            if (view == null) return;
            view.evaluateJavascript(
                    "(function(){return typeof window.__spotifitUpdaterEvent === 'function'})()",
                    value -> {
                        if (value != null && value.contains("true")) {
                            emitRaw(payload);
                            activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                                    .edit().remove(PENDING_RESULT).apply();
                        } else {
                            deliverPending(payload, attempt + 1);
                        }
                    });
        }, attempt == 0 ? 4000 : 2000);
    }

    private void emit(JSONObject event) {
        emitRaw(event.toString());
    }

    private void emitRaw(final String payload) {
        main.post(() -> {
            WebView view = webView;
            if (view == null) return;
            try {
                view.evaluateJavascript(
                        "window.__spotifitUpdaterEvent && window.__spotifitUpdaterEvent("
                                + JSONObject.quote(payload) + ")",
                        null);
            } catch (Exception error) {
                Log.w(TAG, "the page did not take the update event", error);
            }
        });
    }

    private void emitProgress(int percent, long done, long total) {
        try {
            JSONObject event = new JSONObject();
            event.put("type", "progress");
            event.put("percent", percent);
            event.put("transferred", done);
            event.put("total", total);
            emit(event);
        } catch (Exception ignored) {
            // progress is optional
        }
    }

    private void emitInstall(boolean ok, String code, String message) {
        String payload = installEvent(ok, code, message, remoteVersion);
        if (!ok) savePendingResult(activity, payload);
        emitRaw(payload);
    }

    private static String installEvent(
            boolean ok, String code, String message, String version) {
        try {
            JSONObject event = new JSONObject();
            event.put("type", "install");
            event.put("ok", ok);
            event.put("code", code);
            event.put("message", message == null ? "" : message);
            event.put("version", version == null ? "" : version);
            return event.toString();
        } catch (Exception error) {
            return "{\"type\":\"install\",\"ok\":false,\"code\":\"INSTALL_FAILED\"}";
        }
    }

    private static void savePendingResult(Context context, String payload) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            prefs.edit().putString(PENDING_RESULT, payload).apply();
        } catch (Exception error) {
            Log.w(TAG, "the install result was not saved", error);
        }
    }

    private void notifyUpdate(String version) {
        boolean french = Locale.getDefault().getLanguage().startsWith("fr");
        String title = french ? "Mise à jour disponible" : "Update available";
        String text = french
                ? "Spotifit " + version + " est disponible. Touche pour installer."
                : "Spotifit " + version + " is available. Tap to install.";
        notify(activity, title, text);
    }

    private static void notifyFailure(Context context, String code, String message) {
        boolean french = Locale.getDefault().getLanguage().startsWith("fr");
        String text = code + (message == null || message.isEmpty() ? "" : " · " + message);
        notify(context, french ? "Installation impossible" : "Install failed", text);
    }

    private static void notify(Context context, String title, String text) {
        try {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID, "Spotifit updates", NotificationManager.IMPORTANCE_DEFAULT);
                manager.createNotificationChannel(channel);
            }
            Intent open = new Intent(context, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pending = PendingIntent.getActivity(context, 0, open, flags);
            Notification notification = new NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                    .setContentIntent(pending)
                    .setAutoCancel(true)
                    .build();
            manager.notify(NOTIFICATION_ID, notification);
        } catch (Exception error) {
            Log.w(TAG, "the notification was not shown", error);
        }
    }

    static boolean canInstallPackages(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        try {
            return context.getPackageManager().canRequestPackageInstalls();
        } catch (Exception error) {
            Log.w(TAG, "cannot read the install permission", error);
            return false;
        }
    }

    private String installedVersionName() {
        try {
            PackageInfo info = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
            return info.versionName == null ? "" : info.versionName;
        } catch (Exception error) {
            Log.w(TAG, "cannot read the installed version", error);
            return "";
        }
    }

    private static void putError(JSONObject event, String code, String message) {
        try {
            event.put("available", false);
            event.put("code", code);
            event.put("error", message);
        } catch (Exception ignored) {
            // the event keeps its defaults
        }
    }

    private static String statusName(int status) {
        switch (status) {
            case PackageInstaller.STATUS_SUCCESS:
                return "INSTALL_SUCCEEDED";
            case PackageInstaller.STATUS_FAILURE_ABORTED:
                return "INSTALL_FAILED_ABORTED";
            case PackageInstaller.STATUS_FAILURE_BLOCKED:
                return "INSTALL_FAILED_BLOCKED";
            case PackageInstaller.STATUS_FAILURE_CONFLICT:
                return "INSTALL_FAILED_CONFLICT";
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE:
                return "INSTALL_FAILED_INCOMPATIBLE";
            case PackageInstaller.STATUS_FAILURE_INVALID:
                return "INSTALL_FAILED_INVALID_APK";
            case PackageInstaller.STATUS_FAILURE_STORAGE:
                return "INSTALL_FAILED_STORAGE";
            case PackageInstaller.STATUS_PENDING_USER_ACTION:
                return "INSTALL_PENDING_USER_ACTION";
            case PackageInstaller.STATUS_FAILURE:
                return "INSTALL_FAILED";
            default:
                return "INSTALL_STATUS_" + status;
        }
    }
}
