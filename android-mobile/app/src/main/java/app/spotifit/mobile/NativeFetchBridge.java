package app.spotifit.mobile;

import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Field;
import java.net.CookieHandler;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Runs the renderer's cross-origin requests here, in the app process, where the
 * WebView CORS rules do not apply. Without it the browser blocks YouTube Music
 * and SoundCloud calls that the desktop app makes from Electron's main process.
 *
 * The async call is the one the page uses: a synchronous JavascriptInterface
 * call freezes the page's JavaScript until the network answers, which made the
 * app slow to start and janky. The result comes back through
 * window.__spotifitNativeFetchDone.
 */
public class NativeFetchBridge {

    public static final String NAME = "SpotifitNativeBridge";

    private static final int TIMEOUT_MS = 25_000;
    private static final int MAX_BODY_BYTES = 12 * 1024 * 1024;
    private static final String USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                    + "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private static final ExecutorService POOL = Executors.newFixedThreadPool(6);

    static {
        CookieHandler.setDefault(
                new CookieManager(null, CookiePolicy.ACCEPT_ALL));
    }

    private final WebView webView;

    public NativeFetchBridge(WebView webView) {
        this.webView = webView;
    }

    /** Runs the request off the JavaScript thread and answers through a callback. */
    @JavascriptInterface
    public void fetchAsync(
            final String url,
            final String method,
            final String headersJson,
            final String body,
            final String withCredentials,
            final String requestId) {
        POOL.execute(() -> {
            final String result = perform(url, method, headersJson, body);
            if (webView == null) return;
            webView.post(() -> webView.evaluateJavascript(
                    "window.__spotifitNativeFetchDone("
                            + JSONObject.quote(requestId) + ","
                            + JSONObject.quote(result) + ")",
                    null));
        });
    }

    /** Kept for older bundles: blocks until the request is done. */
    @JavascriptInterface
    public String fetch(
            String url,
            String method,
            String headersJson,
            String body,
            String withCredentials) {
        return perform(url, method, headersJson, body);
    }

    private static String perform(
            String url,
            String method,
            String headersJson,
            String body) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            String verb = method == null || method.isEmpty() ? "GET" : method.toUpperCase();
            setMethod(connection, verb);
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", USER_AGENT);
            connection.setRequestProperty("Accept-Encoding", "identity");

            if (headersJson != null && headersJson.length() > 2) {
                JSONObject headers = new JSONObject(headersJson);
                Iterator<String> keys = headers.keys();
                while (keys.hasNext()) {
                    String key = keys.next();
                    if ("cookie".equalsIgnoreCase(key)
                            || "user-agent".equalsIgnoreCase(key)
                            || "accept-encoding".equalsIgnoreCase(key)
                            || "host".equalsIgnoreCase(key)
                            || "content-length".equalsIgnoreCase(key)) {
                        continue;
                    }
                    connection.setRequestProperty(key, headers.getString(key));
                }
            }

            if (body != null && !body.isEmpty() && !"GET".equals(verb) && !"HEAD".equals(verb)) {
                connection.setDoOutput(true);
                byte[] payload = body.getBytes("UTF-8");
                connection.setFixedLengthStreamingMode(payload.length);
                OutputStream out = connection.getOutputStream();
                try {
                    out.write(payload);
                } finally {
                    out.close();
                }
            }

            int status = connection.getResponseCode();
            String statusText = connection.getResponseMessage();

            JSONObject responseHeaders = new JSONObject();
            for (Map.Entry<String, List<String>> entry : connection.getHeaderFields().entrySet()) {
                String key = entry.getKey();
                if (key == null || entry.getValue() == null || entry.getValue().isEmpty()) continue;
                responseHeaders.put(key, joinValues(entry.getValue()));
            }

            InputStream stream = status >= 400
                    ? connection.getErrorStream()
                    : connection.getInputStream();
            byte[] bytes = readBody(stream);

            JSONObject result = new JSONObject();
            result.put("status", status);
            result.put("statusText", statusText == null ? "" : statusText);
            result.put("headers", responseHeaders);
            result.put("bodyB64", bytes == null
                    ? ""
                    : Base64.encodeToString(bytes, Base64.NO_WRAP));
            return result.toString();
        } catch (Exception error) {
            try {
                JSONObject result = new JSONObject();
                result.put("error", error.getClass().getSimpleName() + ": "
                        + (error.getMessage() == null ? "" : error.getMessage()));
                return result.toString();
            } catch (Exception ignored) {
                return "{\"error\":\"network request failed\"}";
            }
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static String joinValues(List<String> values) {
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < values.size(); i++) {
            if (i > 0) builder.append(", ");
            builder.append(values.get(i));
        }
        return builder.toString();
    }

    private static byte[] readBody(InputStream stream) throws Exception {
        if (stream == null) return null;
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[16 * 1024];
        int read;
        int total = 0;
        while ((read = stream.read(chunk)) != -1) {
            total += read;
            if (total > MAX_BODY_BYTES) break;
            buffer.write(chunk, 0, read);
        }
        stream.close();
        return buffer.toByteArray();
    }

    /** HttpURLConnection refuses PATCH by name; set it through the field. */
    private static void setMethod(HttpURLConnection connection, String method) throws Exception {
        try {
            connection.setRequestMethod(method);
        } catch (java.net.ProtocolException refused) {
            Field field = HttpURLConnection.class.getDeclaredField("method");
            field.setAccessible(true);
            field.set(connection, method);
        }
    }
}
