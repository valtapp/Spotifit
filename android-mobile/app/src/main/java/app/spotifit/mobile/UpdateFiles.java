package app.spotifit.mobile;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/** File work for the updater: read the release file, download, check the APK. */
final class UpdateFiles {

    private static final String TAG = "SpotifitUpdate";
    private static final int TIMEOUT_MS = 30_000;
    private static final String USER_AGENT = "Spotifit-Android";

    interface Progress {
        void onProgress(int percent, long done, long total);
    }

    private UpdateFiles() {
    }

    static JSONObject readJson(String url) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", USER_AGENT);
            connection.setRequestProperty("Cache-Control", "no-cache");
            int code = connection.getResponseCode();
            if (code >= 400) {
                throw new IllegalStateException("release file: HTTP " + code);
            }
            InputStream in = connection.getInputStream();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            try {
                byte[] chunk = new byte[8192];
                int read;
                while ((read = in.read(chunk)) != -1) {
                    buffer.write(chunk, 0, read);
                    if (buffer.size() > 512 * 1024) break;
                }
            } finally {
                in.close();
            }
            return new JSONObject(buffer.toString("UTF-8"));
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    static File download(Context context, String url, String version, String sha, Progress progress)
            throws Exception {
        File dir = context.getExternalFilesDir("updates");
        if (dir == null) dir = new File(context.getFilesDir(), "updates");
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IllegalStateException("cannot create the download folder " + dir);
        }

        File target = new File(dir, "spotifit-" + safeName(version) + ".apk");
        if (target.exists() && !sha.isEmpty() && sha.equals(sha256Of(target))) {
            Log.i(TAG, "the verified APK is already downloaded");
            progress.onProgress(100, target.length(), target.length());
            return target;
        }

        File temp = new File(dir, "spotifit-download.tmp");
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", USER_AGENT);
            connection.setRequestProperty("Accept", "application/vnd.android.package-archive");

            int code = connection.getResponseCode();
            if (code >= 400) {
                throw new IllegalStateException("download failed: HTTP " + code);
            }

            long total = parseLong(connection.getHeaderField("Content-Length"), -1);
            InputStream in = new BufferedInputStream(connection.getInputStream());
            OutputStream out = new FileOutputStream(temp);
            try {
                byte[] chunk = new byte[64 * 1024];
                long done = 0;
                long lastReport = 0;
                int read;
                while ((read = in.read(chunk)) != -1) {
                    out.write(chunk, 0, read);
                    done += read;
                    long now = System.currentTimeMillis();
                    if (now - lastReport > 250) {
                        lastReport = now;
                        progress.onProgress(total > 0 ? (int) (done * 100 / total) : 0,
                                done, total);
                    }
                }
                progress.onProgress(100, done, total > 0 ? total : done);
            } finally {
                try {
                    out.close();
                } catch (Exception ignored) {
                    // the temp file is replaced on the next try
                }
                in.close();
            }
        } finally {
            if (connection != null) connection.disconnect();
        }

        if (target.exists() && !target.delete()) {
            Log.w(TAG, "the old APK could not be removed");
        }
        if (!temp.renameTo(target)) {
            throw new IllegalStateException("cannot keep the downloaded file in " + dir);
        }
        return target;
    }

    static String emptyOrShort(File apk) {
        long length = apk.length();
        if (length < 1024) {
            return "the downloaded file is empty (" + length + " bytes)";
        }
        return null;
    }

    static String hashMismatch(File apk, String expected) throws Exception {
        if (expected == null || expected.isEmpty()) return null;
        String actual = sha256Of(apk);
        if (actual.equals(expected)) return null;
        return "sha256 mismatch: expected " + expected + ", the file has " + actual;
    }

    static String sha256Of(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] chunk = new byte[64 * 1024];
            int read;
            while ((read = in.read(chunk)) != -1) {
                digest.update(chunk, 0, read);
            }
        }
        return toHex(digest.digest());
    }

    /**
     * A key change makes every install fail with no detail: the system only says
     * "App not installed". The keys are compared here, before the install.
     */
    static String signatureMismatch(Context context, File apk) {
        try {
            PackageManager manager = context.getPackageManager();
            int flags = PackageManager.GET_SIGNATURES;
            PackageInfo archive = manager.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
            PackageInfo installed = manager.getPackageInfo(context.getPackageName(), flags);
            if (archive == null) {
                return "Android cannot read the downloaded package: the file is incomplete";
            }
            if (archive.signatures == null || archive.signatures.length == 0
                    || installed.signatures == null || installed.signatures.length == 0) {
                return null;
            }
            String newKey = signaturesDigest(archive.signatures);
            String installedKey = signaturesDigest(installed.signatures);
            if (!newKey.equals(installedKey)) {
                return "this APK is signed with a different key: uninstall Spotifit once, "
                        + "then install the new APK";
            }
            return null;
        } catch (Exception error) {
            Log.w(TAG, "the signature check was skipped", error);
            return null;
        }
    }

    private static String signaturesDigest(android.content.pm.Signature[] signatures)
            throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        for (android.content.pm.Signature signature : signatures) {
            digest.update(signature.toByteArray());
        }
        return toHex(digest.digest());
    }

    /** Compares dotted versions number by number: 2.4.7 is newer than 2.4.6. */
    static boolean isNewer(String remote, String current) {
        String[] left = remote == null ? new String[0] : remote.trim().split("\\.");
        String[] right = current == null ? new String[0] : current.trim().split("\\.");
        int count = Math.max(left.length, right.length);
        for (int i = 0; i < count; i++) {
            int a = i < left.length ? digits(left[i]) : 0;
            int b = i < right.length ? digits(right[i]) : 0;
            if (a != b) return a > b;
        }
        return false;
    }

    private static int digits(String value) {
        StringBuilder number = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c >= '0' && c <= '9') number.append(c);
            if (number.length() > 9) break;
        }
        return number.length() == 0 ? 0 : Integer.parseInt(number.toString());
    }

    private static String toHex(byte[] bytes) {
        StringBuilder out = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) {
            out.append(Character.forDigit((value >> 4) & 0xF, 16));
            out.append(Character.forDigit(value & 0xF, 16));
        }
        return out.toString();
    }

    private static String safeName(String value) {
        if (value == null || value.isEmpty()) return "update";
        return value.replaceAll("[^A-Za-z0-9._-]", "_");
    }

    static long parseLong(String value, long fallback) {
        if (value == null) return fallback;
        try {
            return Long.parseLong(value.trim());
        } catch (Exception error) {
            return fallback;
        }
    }

    static String firstNonEmpty(String first, String second) {
        if (first != null && !first.trim().isEmpty()) return first.trim();
        if (second != null && !second.trim().isEmpty()) return second.trim();
        return "";
    }

    static String describe(Throwable error) {
        if (error == null) return "unknown error";
        String message = error.getMessage();
        return error.getClass().getSimpleName()
                + (message == null || message.isEmpty() ? "" : ": " + message);
    }

    static String lower(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.US);
    }
}
