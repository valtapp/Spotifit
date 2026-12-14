package app.spotifit.mobile;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.util.Log;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Hands the verified APK to the system installer. */
final class UpdateInstaller {

    private static final String TAG = "SpotifitUpdate";

    private UpdateInstaller() {
    }

    /**
     * A PackageInstaller session gives the real result code, which a plain
     * ACTION_VIEW cannot. The receiver answers with STATUS_* names.
     */
    static void install(Activity activity, File apk) {
        try {
            PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params =
                    new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setSize(apk.length());
            int sessionId = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(sessionId)) {
                try (InputStream in = new FileInputStream(apk);
                     OutputStream out = session.openWrite("spotifit.apk", 0, apk.length())) {
                    byte[] chunk = new byte[64 * 1024];
                    int read;
                    while ((read = in.read(chunk)) != -1) {
                        out.write(chunk, 0, read);
                    }
                    session.fsync(out);
                }

                Intent result = new Intent(activity, InstallResultReceiver.class);
                result.setAction(InstallResultReceiver.ACTION_INSTALL_RESULT);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE;
                PendingIntent pending =
                        PendingIntent.getBroadcast(activity, sessionId, result, flags);
                session.commit(pending.getIntentSender());
            }
            Log.i(TAG, "install session " + sessionId + " committed");
        } catch (Exception error) {
            Log.w(TAG, "the installer session failed, opening the file", error);
            openWithInstaller(activity, apk);
        }
    }

    /** No session, so no result code: this is the last resort. */
    static void openWithInstaller(Activity activity, File apk) {
        Uri uri = FileProvider.getUriForFile(
                activity, activity.getPackageName() + ".updates", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        activity.startActivity(intent);
    }
}
