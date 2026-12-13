/*
 * Spotifit on Android: the WebView blocks cross-origin calls to YouTube Music,
 * SoundCloud and the covers proxy, which the desktop app makes from Electron's
 * main process. Send those calls through the native bridge instead, so the
 * renderer behaves the same on both platforms. Loaded before the app bundle.
 *
 * The bridge answers asynchronously: a synchronous call would freeze the page
 * until the network replies, which made the app slow to start.
 */
(function () {
  var bridge = window.SpotifitNativeBridge;
  if (!bridge || !bridge.fetch) return;

  var LOCAL_HOST = "appassets.androidplatform.net";
  var originalFetch = window.fetch ? window.fetch.bind(window) : null;
  var pending = {};
  var sequence = 0;

  window.__spotifitNativeFetchDone = function (id, raw) {
    var resolve = pending[id];
    if (!resolve) return;
    delete pending[id];
    resolve(raw);
  };

  function isRemote(url) {
    return (
      /^https?:\/\//i.test(url) && url.indexOf("//" + LOCAL_HOST + "/") === -1
    );
  }

  function readHeaders(source) {
    var out = {};
    if (!source) return out;
    if (
      typeof source.forEach === "function" &&
      typeof source.get === "function"
    ) {
      source.forEach(function (value, key) {
        out[key] = value;
      });
      return out;
    }
    if (Array.isArray(source)) {
      source.forEach(function (pair) {
        out[pair[0]] = pair[1];
      });
      return out;
    }
    Object.keys(source).forEach(function (key) {
      out[key] = source[key];
    });
    return out;
  }

  function decodeBase64(value) {
    var binary = atob(value || "");
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function bodyText(body) {
    if (body === undefined || body === null) return "";
    if (typeof body === "string") return body;
    return null;
  }

  function callBridge(url, method, headers, payload, credentials) {
    if (typeof bridge.fetchAsync !== "function") {
      return Promise.resolve(
        bridge.fetch(url, method, headers, payload, credentials),
      );
    }
    return new Promise(function (resolve, reject) {
      var id = "r" + (sequence += 1);
      pending[id] = resolve;
      try {
        bridge.fetchAsync(url, method, headers, payload, credentials, id);
      } catch (error) {
        delete pending[id];
        reject(error);
      }
    });
  }

  window.fetch = function (input, init) {
    var isRequest = typeof input === "object" && input !== null;
    var url = typeof input === "string" ? input : isRequest ? input.url : "";
    var request = isRequest ? input : null;

    if (!isRemote(url) || !originalFetch) {
      return originalFetch
        ? originalFetch(input, init)
        : Promise.reject(new TypeError("Network request failed"));
    }

    init = init || {};
    var method = String(
      init.method || (request && request.method) || "GET",
    ).toUpperCase();
    var payload = bodyText(
      init.body !== undefined && init.body !== null
        ? init.body
        : request && request.body,
    );
    if (payload === null) return originalFetch(input, init);

    var headers = readHeaders(init.headers || (request && request.headers));
    var credentials = init.credentials === "include" ? "1" : "0";

    return callBridge(
      url,
      method,
      JSON.stringify(headers),
      payload,
      credentials,
    ).then(function (raw) {
      var parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        throw new TypeError("Network request failed");
      }
      if (!parsed || parsed.error) {
        throw new TypeError(
          (parsed && parsed.error) || "Network request failed",
        );
      }

      var responseHeaders = new Headers();
      Object.keys(parsed.headers || {}).forEach(function (key) {
        try {
          responseHeaders.set(key, parsed.headers[key]);
        } catch (error) {
          /* a header the browser refuses: drop it */
        }
      });

      var status = parsed.status || 200;
      var empty =
        status === 204 ||
        status === 205 ||
        status === 304 ||
        parsed.bodyB64 === "";

      return new Response(empty ? null : decodeBase64(parsed.bodyB64), {
        status: status,
        statusText: parsed.statusText || "",
        headers: responseHeaders,
      });
    });
  };
})();
