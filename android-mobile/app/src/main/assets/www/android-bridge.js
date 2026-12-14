/*
 * Spotifit on Android: the web bundle talks to window.linerElectron, which only
 * Electron provides. Without it the app crashes on `?.method(...)`: optional
 * chaining guards a missing object, not a missing method.
 *
 * Signatures follow electron/preload.ts. A call the main process answers over
 * IPC returns a promise here too, and a send-only call returns nothing.
 * Loaded after native-bridge.js and before the app bundle.
 */
(function () {
  var updater = window.SpotifitUpdater || null;
  var APP_VERSION = "2.4.3";

  function parse(raw) {
    try {
      return JSON.parse(raw || "{}");
    } catch (error) {
      return {};
    }
  }

  function toPromise(value) {
    return Promise.resolve(value);
  }

  function ok() {
    return toPromise(undefined);
  }

  function noop() {
    return undefined;
  }

  function unsubscribe() {
    return function () {};
  }

  function session(key, options) {
    var listeners = [];
    var raw = null;
    var value = null;

    function read() {
      var next;
      try {
        next = window.localStorage.getItem(key);
      } catch (error) {
        return value;
      }
      if (next === raw) return value;
      raw = next;
      try {
        value = next ? JSON.parse(next) : null;
      } catch (error) {
        value = null;
      }
      return value;
    }

    function save(next) {
      try {
        if (next === null || next === undefined) {
          window.localStorage.removeItem(key);
        } else {
          window.localStorage.setItem(key, JSON.stringify(next));
        }
      } catch (error) {
        /* no storage left: the session lives for this run only */
      }
      raw = null;
      value = next === undefined ? null : next;
      listeners.slice().forEach(function (fn) {
        try {
          fn(read());
        } catch (error) {
          /* one bad listener must not stop the others */
        }
      });
    }

    var api = {
      get: read,
      set: function (next) {
        save(next);
        return toPromise(read());
      },
      onChange: function (cb) {
        if (typeof cb !== "function") return unsubscribe();
        listeners.push(cb);
        return function () {
          listeners = listeners.filter(function (fn) {
            return fn !== cb;
          });
        };
      },
    };

    if (options && options.refresh) {
      api.refresh = function (input) {
        var base = (input && input.apiBaseUrl) || "";
        var token = (input && input.refreshToken) || read()?.refreshToken;
        if (!base || !token) {
          return toPromise({ outcome: "signed_out", reason: "no_token", session: null });
        }
        var address = base.replace(/\/+$/, "") + "/v1/auth/refresh";
        return window
          .fetch(address, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: token }),
          })
          .then(function (response) {
            if (!response.ok) {
              return {
                outcome: "transient",
                reason: String(response.status),
                session: read(),
              };
            }
            return response.json().then(function (next) {
              var merged = Object.assign({}, read() || {}, next || {});
              save(merged);
              return { outcome: "refreshed", session: merged };
            });
          })
          .catch(function (error) {
            return {
              outcome: "transient",
              reason: String(error && error.message),
              session: read(),
            };
          });
      };
    }

    return api;
  }

  var updateListeners = {
    available: [],
    progress: [],
    downloaded: [],
    error: [],
  };

  var lastUpdateState = "idle";

  function emitUpdate(kind, payload) {
    (updateListeners[kind] || []).slice().forEach(function (fn) {
      try {
        fn(payload);
      } catch (error) {
        /* one bad listener must not stop the others */
      }
    });
  }

  function onUpdate(kind) {
    return function (cb) {
      if (typeof cb !== "function") return unsubscribe();
      updateListeners[kind].push(cb);
      return function () {
        updateListeners[kind] = updateListeners[kind].filter(function (fn) {
          return fn !== cb;
        });
      };
    };
  }

  var update = {
    getAppVersion: function () {
      return toPromise(updater ? updater.currentVersion() : APP_VERSION);
    },

    checkForUpdates: function () {
      if (!updater) return toPromise({ available: false });
      var result = parse(updater.check());
      if (result.error || !result.available) return toPromise(result);
      var status = parse(updater.updateStatus());
      if (status.state === "downloading" || status.state === "ready") {
        window.__spotifitUpdate(JSON.stringify(status));
      } else {
        emitUpdate("available", {
          version: String(result.version || ""),
          releaseNotes: result.notes || "",
        });
      }
      return toPromise(result);
    },

    downloadUpdate: function () {
      if (updater) updater.download();
      return toPromise({ success: true });
    },

    quitAndInstall: function () {
      if (updater) updater.install();
      return toPromise(true);
    },
  };

  /** Called by the native updater with its JSON status. */
  window.__spotifitUpdate = function (raw) {
    var status = parse(raw);
    var state = status.state || "idle";
    if (state === "downloading") {
      emitUpdate("progress", {
        percent: status.percent || 0,
        transferred: 0,
        total: 0,
        bytesPerSecond: 0,
      });
    } else if (state === "ready" && lastUpdateState !== "ready") {
      emitUpdate("downloaded", { version: status.version || "" });
    } else if (state === "error") {
      emitUpdate("error", { message: status.message || "update_failed" });
    }
    lastUpdateState = state;
  };

  var known = {
    platform: "android",
    isHyprland: false,

    authSession: session("spotifit_auth_session", { refresh: true }),
    youtubeAuthSession: session("spotifit_youtube_session"),

    minimize: ok,
    toggleMaximize: ok,
    toggleFullScreen: ok,
    close: function () {
      return toPromise(true);
    },
    sleepHold: ok,

    isMaximized: function () {
      return toPromise(false);
    },
    isFullScreen: function () {
      return toPromise(false);
    },

    onWindowStateChange: unsubscribe,
    onWindowRestored: unsubscribe,
    onWindowMinimized: unsubscribe,

    notePresence: noop,
    dragStart: noop,
    dragMove: noop,
    dragEnd: noop,

    getAppVersion: update.getAppVersion,
    checkForUpdates: update.checkForUpdates,
    downloadUpdate: update.downloadUpdate,
    quitAndInstall: update.quitAndInstall,
    onUpdateAvailable: onUpdate("available"),
    onUpdateDownloadProgress: onUpdate("progress"),
    onUpdateDownloaded: onUpdate("downloaded"),
    onUpdateError: onUpdate("error"),

    takeDeeplink: function () {
      return toPromise(null);
    },
    onDeeplink: unsubscribe,

    signRequest: signRequest,
    signCoverUrl: function () {
      return Promise.reject(new Error("signer_unavailable"));
    },
    signRawPayload: function () {
      return toPromise("");
    },
    syncServerTime: function () {
      return toPromise(Date.now());
    },
    getServerTimeOffset: function () {
      return toPromise(0);
    },

    setEdgeKey: noop,
    setAppIcon: ok,
    saveSettings: function () {
      return toPromise(true);
    },
    setOverlayAuthenticated: noop,

    getStorageLocation: function () {
      return toPromise({
        custom: false,
        dir: "",
        unavailable: true,
        result: null,
      });
    },
    pickStorageLocation: ok,
    planStorageReset: ok,
    applyStorageLocation: ok,
    verifyStorageLocation: ok,
    openDownloads: ok,
    openExportFolder: ok,

    getCacheStats: function () {
      return toPromise({
        bytes: 0,
        audioBytes: 0,
        coverBytes: 0,
        httpBytes: 0,
        count: 0,
        cachePath: "",
      });
    },
    openCacheFolder: ok,
    clearCoversCache: function () {
      return toPromise(true);
    },
    clearAudioCache: function () {
      return toPromise(true);
    },
    clearHttpCache: function () {
      return toPromise(true);
    },
    localTracksUsage: function () {
      return toPromise({ bytes: 0, count: 0 });
    },

    savedTracksList: function () {
      return toPromise([]);
    },
    savedTracksGetLyrics: function () {
      return toPromise(null);
    },
    savedTracksRemove: function () {
      return toPromise(true);
    },
    savedTracksRemoveAll: function () {
      return toPromise(0);
    },
    savedTracksOpenFolder: function () {
      return toPromise(true);
    },
    savedTracksUsage: function () {
      return toPromise(0);
    },
    savedTracksUsageOf: function () {
      return toPromise({});
    },

    getDiscordStatus: function () {
      return toPromise({ connected: false });
    },
    discordUpdateState: noop,
    discordUpdateSettings: noop,

    getOverlayInitialState: function () {
      return toPromise(null);
    },
    onOverlayAction: unsubscribe,
    onOverlayState: unsubscribe,
    onOverlayVisibility: unsubscribe,
    onOverlaySettingsChanged: unsubscribe,
    sendOverlayAction: noop,
    closeOverlay: noop,
    warmOverlay: noop,
    overlayReady: noop,
    overlayUpdateState: noop,
    updateOverlaySettings: noop,
    pauseOverlayShortcuts: noop,

    touchbarUpdateState: noop,
    sendTouchBarAction: noop,
    onTouchBarAction: unsubscribe,
    onTouchBarRequestSync: unsubscribe,
    getTouchBarInitialState: function () {
      return toPromise(null);
    },
  };

  /*
   * The phone has no native signer: the signing key stays in the Electron main
   * process. Say so with a real error, so the caller keeps its "unsigned" path
   * and never treats an unsigned value as signed.
   */
  function signRequest() {
    return Promise.reject(new Error("signer_unavailable"));
  }

  var absent = {
    fetchCover: true,
    mintPoToken: true,
    youtubePlayerEval: true,
    youtubeTvSession: true,
    youtubeSolveN: true,
    diagnoseNetwork: true,
    probeNetwork: true,
  };

  var real = {};
  Object.keys(known).forEach(function (key) {
    real[key] = known[key];
  });

  // one function per name, so a render that reads the same name twice gets the
  // same value and does not loop on a changed dependency
  var fallbacks = Object.create(null);

  function fallbackFor(name) {
    if (!fallbacks[name]) {
      fallbacks[name] = function () {
        return toPromise(undefined);
      };
    }
    return fallbacks[name];
  }

  // every name the bundle asks for answers something, even an unknown one
  window.linerElectron = new Proxy(real, {
    get: function (target, name) {
      if (name in target) return target[name];
      if (typeof name === "symbol") return undefined;
      if (name === "then" || name === "toJSON") return undefined;
      if (absent[name]) return undefined;
      return fallbackFor(name);
    },
    has: function () {
      return true;
    },
  });
})();
