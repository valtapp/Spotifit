package app.spotifit.mobile;

import android.app.Activity;
import android.webkit.JavascriptInterface;

/** Small shell bridge: the web app can close the Android activity. */
public class ShellBridge {

    public static final String NAME = "SpotifitShell";

    private final Activity activity;

    ShellBridge(Activity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public void closeApp() {
        activity.runOnUiThread(activity::finish);
    }
}
