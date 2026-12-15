package app.spotifit.mobile;

import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

/**
 * Bridge between the web player and the Android media notification: the page
 * sends the current track and play state here, and the notification buttons
 * come back to the page as window.__spotifitMediaCommand(command).
 */
public class MediaBridge {

    public static final String NAME = "SpotifitMedia";

    private final MainActivity activity;
    private final WebView webView;

    MediaBridge(MainActivity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        MediaPlaybackService.setCommandSink(this::sendCommand);
        MediaPlaybackService.setPulseSink(this::sendPulse);
    }

    private void sendPulse() {
        final WebView view = webView;
        if (view == null) return;
        view.post(() -> view.evaluateJavascript(
                "window.__spotifitMediaPulse && window.__spotifitMediaPulse()", null));
    }

    private void sendCommand(String command) {
        final WebView view = webView;
        if (view == null || command == null) return;
        final String script =
                "window.__spotifitMediaCommand && window.__spotifitMediaCommand("
                        + JSONObject.quote(command) + ")";
        view.post(() -> view.evaluateJavascript(script, null));
    }

    @JavascriptInterface
    public void update(String json) {
        if (json == null) return;
        try {
            JSONObject data = new JSONObject(json);
            MediaPlaybackService.State state = new MediaPlaybackService.State();
            state.title = data.optString("title", "");
            state.artist = data.optString("artist", "");
            state.artworkUrl = data.optString("artworkUrl", "");
            state.playing = data.optBoolean("playing", false);
            state.durationMs = data.optLong("durationMs", 0);
            state.positionMs = data.optLong("positionMs", 0);
            MediaPlaybackService.update(activity, state);
        } catch (Exception error) {
            // ignore a malformed update
        }
    }

    @JavascriptInterface
    public void clear() {
        MediaPlaybackService.stop(activity);
    }

    @JavascriptInterface
    public void requestNotificationPermission() {
        activity.runOnUiThread(activity::requestNotificationPermission);
    }

    void detach() {
        MediaPlaybackService.setCommandSink(null);
        MediaPlaybackService.setPulseSink(null);
    }
}
