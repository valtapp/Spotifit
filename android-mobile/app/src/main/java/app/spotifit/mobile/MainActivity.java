package app.spotifit.mobile;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

/**
 * Spotifit on Android: the same web app as the desktop renderer, loaded from
 * the APK assets through a secure local origin so the API accepts its requests.
 */
public class MainActivity extends AppCompatActivity {

    private static final String APP_URL =
            "https://appassets.androidplatform.net/assets/www/index.html";

    private static final int NOTIFICATION_PERMISSION_REQUEST = 4210;

    private static final String AUTH_CALLBACK_PREFIX = "spotifit://auth-callback";

    private WebView webView;
    private UpdateBridge updateBridge;
    private AuthBridge authBridge;
    private MediaBridge mediaBridge;
    private boolean notificationPermissionAsked = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClientCompat() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    @NonNull WebView view, @NonNull android.webkit.WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                    @NonNull WebView view, @NonNull android.webkit.WebResourceRequest request) {
                String url = request.getUrl().toString();
                // keep the app inside, send real web links to the browser
                if (url.startsWith("https://appassets.androidplatform.net")) return false;
                startActivity(new android.content.Intent(
                        android.content.Intent.ACTION_VIEW, request.getUrl()));
                return true;
            }
        });

        // keep the app clear of the status and navigation bars
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, insets) -> {
            androidx.core.graphics.Insets bars =
                    insets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(0, bars.top, 0, bars.bottom);
            return insets;
        });

        // cross-origin calls leave the CORS rules behind
        webView.addJavascriptInterface(new NativeFetchBridge(webView), NativeFetchBridge.NAME);
        webView.addJavascriptInterface(new ShellBridge(this), ShellBridge.NAME);

        // the app reads the release file, downloads and installs its own updates
        updateBridge = new UpdateBridge(this, webView);
        webView.addJavascriptInterface(updateBridge, UpdateBridge.NAME);

        // Google sign-in opens the system browser and returns by deep link
        authBridge = new AuthBridge(this, webView);
        webView.addJavascriptInterface(authBridge, AuthBridge.NAME);

        // the media card on the lock screen and in the notification shade
        mediaBridge = new MediaBridge(this, webView);
        webView.addJavascriptInterface(mediaBridge, MediaBridge.NAME);

        setContentView(webView);
        webView.loadUrl(APP_URL);

        handleAuthIntent(getIntent());
        // one silent check on every launch, without waiting for a tap
        updateBridge.checkInBackground();
    }

    /**
     * Android 13 and later ask the user before an app may post a notification.
     * The media notification asks when the first track starts playing; the
     * update notification asks the same way when it has something to say.
     */
    void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        if (isFinishing() || isDestroyed()) return;
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        if (notificationPermissionAsked) return;
        notificationPermissionAsked = true;
        requestPermissions(
                new String[]{Manifest.permission.POST_NOTIFICATIONS},
                NOTIFICATION_PERMISSION_REQUEST);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthIntent(intent);
    }

    private void handleAuthIntent(Intent intent) {
        if (intent == null || intent.getData() == null || authBridge == null) return;
        String url = intent.getData().toString();
        if (url.startsWith(AUTH_CALLBACK_PREFIX)) authBridge.deliver(url);
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    /**
     * The web app decides first: it closes overlays and walks its own router
     * history. The app only leaves from the home screen.
     */
    @Override
    public void onBackPressed() {
        WebView view = webView;
        if (view == null) {
            super.onBackPressed();
            return;
        }
        view.evaluateJavascript(
                "(function(){try{return window.spotifitHandleBack?String(window.spotifitHandleBack()):'false'}catch(e){return 'false'}})()",
                value -> {
                    if (value != null && value.contains("true")) return;
                    finish();
                });
    }

    @Override
    protected void onDestroy() {
        if (mediaBridge != null) {
            mediaBridge.detach();
            mediaBridge = null;
        }
        // a clean close removes the media card; a rotation or a pause keeps it
        if (isFinishing()) {
            MediaPlaybackService.stop(this);
        }
        updateBridge = null;
        if (webView != null) {
            webView.setVisibility(View.GONE);
            webView.destroy();
        }
        super.onDestroy();
    }
}
