package app.spotifit.mobile;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import androidx.core.content.FileProvider;

import java.io.File;

/**
 * Hands the downloaded APK to the installer. Android 8+ refuses a file:// URI
 * coming from another app, so the APK needs a content:// address with a short
 * read grant.
 */
public class UpdateFileProvider extends FileProvider {

    private static final String AUTHORITY = "app.spotifit.mobile.updates";

    /** content:// address of the APK, granted to the installer for this launch. */
    public static Uri uriFor(Context context, File file) {
        try {
            Uri uri = FileProvider.getUriForFile(context, AUTHORITY, file);
            context.grantUriPermission(
                    "com.android.packageinstaller", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return uri;
        } catch (Exception ignored) {
            return Uri.fromFile(file);
        }
    }
}
