/*
 * Spotifit on Android: the updater store in the app calls window.linerElectron,
 * which only Electron provides. Map those few calls to the native updater, so
 * the same update card, progress and "install" button work on the phone.
 * Loaded after native-bridge.js and before the app bundle.
 */
(function () {
  var native = window.SpotifitUpdater;
  if (!native) return;

  function parse(raw) {
    try {
      return JSON.parse(raw || "{}");
    } catch (error) {
      return {};
    }
  }

  var listeners = {
    available: [],
    progress: [],
    downloaded: [],
    error: [],
  };

  var lastState = "idle";

  function emit(kind, payload) {
    (listeners[kind] || []).forEach(function (fn) {
      try {
        fn(payload);
      } catch (error) {
        /* one bad listener must not stop the others */
      }
    });
  }

  function on(kind) {
    return function (cb) {
      listeners[kind].push(cb);
      return function () {
        listeners[kind] = listeners[kind].filter(function (fn) {
          return fn !== cb;
        });
      };
    };
  }

  window.__spotifitUpdate = function (raw) {
    var status = parse(raw);
    var state = status.state || "idle";
    if (state === "downloading") {
      emit("progress", {
        percent: status.percent || 0,
        transferred: 0,
        total: 0,
        bytesPerSecond: 0,
      });
    } else if (state === "ready" && lastState !== "ready") {
      emit("downloaded", { version: status.version || "" });
    } else if (state === "error") {
      emit("error", { message: status.message || "update_failed" });
    }
    lastState = state;
  };

  var api = window.linerElectron || {};

  api.getAppVersion = function () {
    return Promise.resolve(native.currentVersion());
  };

  api.checkForUpdates = function () {
    var result = parse(native.check());
    if (result.error || !result.available) return Promise.resolve(result);
    var status = parse(native.updateStatus());
    if (status.state === "downloading" || status.state === "ready") {
      window.__spotifitUpdate(JSON.stringify(status));
    } else {
      emit("available", {
        version: String(result.version || ""),
        releaseNotes: result.notes || "",
      });
    }
    return Promise.resolve(result);
  };

  api.downloadUpdate = function () {
    native.download();
    return Promise.resolve({ success: true });
  };

  api.quitAndInstall = function () {
    native.install();
    return Promise.resolve(true);
  };

  api.onUpdateAvailable = on("available");
  api.onUpdateDownloadProgress = on("progress");
  api.onUpdateDownloaded = on("downloaded");
  api.onUpdateError = on("error");

  window.linerElectron = api;
})();
