package app.spotifit.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

/**
 * Opens the Google sign-in page in the system browser and brings the answer
 * back to the page through the spotifit://auth-callback deep link.
 */
public class AuthBridge {

    public static final String NAME = "SpotifitAuth";

    private static final String CALLBACK_PREFIX = "spotifit://auth-callback";
    private static final String TAG = "SpotifitAuth";
    // a slow cold start must still find the callback when the page is ready
    private static final long PENDING_TTL_MS = 60_000L;

    private final Activity activity;
    private final WebView webView;
    private String pending = "";

    public AuthBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    @JavascriptInterface
    public void openUrl(String url) {
        final String target = url == null ? "" : url;
        if (!target.startsWith("https://")) return;
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(target)));
            } catch (Exception error) {
                Log.w(TAG, "the browser did not open", error);
            }
        });
    }

    @JavascriptInterface
    public synchronized String takePendingCallback() {
        String value = pending;
        pending = "";
        return value;
    }

    synchronized void deliver(final String url) {
        if (url == null || !url.startsWith(CALLBACK_PREFIX)) return;
        pending = url;
        if (webView == null) return;
        final String script =
                "window.__spotifitAuthCallback && window.__spotifitAuthCallback("
                        + JSONObject.quote(url) + ")";
        webView.post(() -> webView.evaluateJavascript(script, null));
        webView.postDelayed(() -> clearIfSame(url), PENDING_TTL_MS);
    }

    private synchronized void clearIfSame(String url) {
        if (url.equals(pending)) pending = "";
    }
}
