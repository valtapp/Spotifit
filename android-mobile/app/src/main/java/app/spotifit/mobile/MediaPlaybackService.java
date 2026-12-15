package app.spotifit.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.content.ContextCompat;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Keeps the Android media card alive while the web player plays: a MediaSession
 * for the lock screen and Bluetooth, and a MediaStyle notification with the
 * cover, the title, the artist and the play/pause, previous and next buttons.
 * The web app owns the playback state and sends it through MediaBridge; the
 * buttons come back to the web app through the same bridge.
 */
public class MediaPlaybackService extends Service {

    public interface CommandSink {
        void run(String command);
    }

    /** A plain holder for the state sent by the web player. */
    public static class State {
        public String title = "";
        public String artist = "";
        public String artworkUrl = "";
        public boolean playing = false;
        public long durationMs = 0;
        public long positionMs = 0;
    }

    private static final String TAG = "SpotifitMedia";
    private static final String CHANNEL_ID = "spotifit_playback";
    private static final int NOTIFICATION_ID = 4211;
    private static final long HEARTBEAT_MS = 1000;
    private static final String WAKE_LOCK_TAG = "SpotifitMedia:playback";

    private static final String ACTION_UPDATE = "app.spotifit.mobile.media.UPDATE";
    public static final String ACTION_PLAY = "app.spotifit.mobile.media.PLAY";
    public static final String ACTION_PAUSE = "app.spotifit.mobile.media.PAUSE";
    public static final String ACTION_TOGGLE = "app.spotifit.mobile.media.TOGGLE";
    public static final String ACTION_NEXT = "app.spotifit.mobile.media.NEXT";
    public static final String ACTION_PREVIOUS = "app.spotifit.mobile.media.PREVIOUS";

    private static volatile CommandSink sink;
    private static volatile Runnable pulseSink;
    private static volatile MediaPlaybackService instance;

    private MediaSession session;
    private NotificationManager notificationManager;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService artLoader = Executors.newSingleThreadExecutor();

    private String title = "";
    private String artist = "";
    private String artworkUrl = "";
    private boolean playing = false;
    private long durationMs = 0;
    private long positionMs = 0;
    private Bitmap artwork;
    private boolean foreground = false;
    private boolean heartbeatRunning = false;
    private PowerManager.WakeLock wakeLock;
    private final Runnable heartbeat = new Runnable() {
        @Override
        public void run() {
            if (!playing) {
                heartbeatRunning = false;
                return;
            }
            MediaPlaybackService.dispatchPulse();
            main.postDelayed(this, HEARTBEAT_MS);
        }
    };

    public static void setCommandSink(CommandSink target) {
        sink = target;
    }

    public static void setPulseSink(Runnable target) {
        pulseSink = target;
    }

    public static void dispatch(String command) {
        CommandSink target = sink;
        if (target != null) target.run(command);
    }

    public static void dispatchPulse() {
        Runnable target = pulseSink;
        if (target != null) target.run();
    }

    /** Called by the bridge with the latest state of the web player. */
    public static void update(Context context, State state) {
        if (state == null) return;
        MediaPlaybackService running = instance;
        if (running != null) {
            running.main.post(() -> running.applyState(state));
            return;
        }
        Intent intent = new Intent(context, MediaPlaybackService.class)
                .setAction(ACTION_UPDATE)
                .putExtra("title", state.title)
                .putExtra("artist", state.artist)
                .putExtra("artworkUrl", state.artworkUrl)
                .putExtra("playing", state.playing)
                .putExtra("durationMs", state.durationMs)
                .putExtra("positionMs", state.positionMs);
        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (Exception error) {
            // Android 12 and later refuse a background start: nothing to show then
            Log.w(TAG, "the media service could not start", error);
        }
    }

    /** Removes the media card and stops the service. */
    public static void stop(Context context) {
        MediaPlaybackService running = instance;
        if (running != null) {
            running.main.post(running::shutdown);
            return;
        }
        try {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancel(NOTIFICATION_ID);
        } catch (Exception error) {
            Log.w(TAG, "the media notification could not be removed", error);
        }
    }

    private static State fromIntent(Intent intent) {
        if (intent == null) return null;
        State state = new State();
        state.title = intent.getStringExtra("title");
        state.artist = intent.getStringExtra("artist");
        state.artworkUrl = intent.getStringExtra("artworkUrl");
        if (state.title == null) state.title = "";
        if (state.artist == null) state.artist = "";
        if (state.artworkUrl == null) state.artworkUrl = "";
        state.playing = intent.getBooleanExtra("playing", false);
        state.durationMs = intent.getLongExtra("durationMs", 0);
        state.positionMs = intent.getLongExtra("positionMs", 0);
        return state;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        notificationManager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notificationManager != null) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "Lecture en cours", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Commandes de lecture de Spotifit");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.setSound(null, null);
            notificationManager.createNotificationChannel(channel);
        }
        session = new MediaSession(this, "Spotifit");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS
                | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                dispatch("play");
            }

            @Override
            public void onPause() {
                dispatch("pause");
            }

            @Override
            public void onSkipToNext() {
                dispatch("next");
            }

            @Override
            public void onSkipToPrevious() {
                dispatch("previous");
            }

            @Override
            public void onStop() {
                dispatch("pause");
            }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        if (ACTION_UPDATE.equals(intent.getAction())) {
            State state = fromIntent(intent);
            if (state != null) applyState(state);
        }
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        foreground = false;
        setHeartbeat(false);
        updateWakeLock(false);
        if (session != null) {
            try {
                session.setActive(false);
                session.release();
            } catch (Exception error) {
                Log.w(TAG, "the media session did not close cleanly", error);
            }
            session = null;
        }
        if (instance == this) instance = null;
        artLoader.shutdownNow();
        super.onDestroy();
    }

    private void applyState(State state) {
        title = state.title == null ? "" : state.title;
        artist = state.artist == null ? "" : state.artist;
        playing = state.playing;
        durationMs = Math.max(0, state.durationMs);
        positionMs = Math.max(0, state.positionMs);
        setHeartbeat(playing);
        updateWakeLock(playing);
        loadArtwork(state.artworkUrl == null ? "" : state.artworkUrl);
        if (session != null && !session.isActive()) session.setActive(true);
        pushMediaState();
        Notification notification = buildNotification();
        if (!foreground) {
            startForegroundCompat(notification);
            foreground = true;
        } else if (notificationManager != null) {
            notificationManager.notify(NOTIFICATION_ID, notification);
        }
    }

    private void shutdown() {
        foreground = false;
        setHeartbeat(false);
        updateWakeLock(false);
        try {
            if (Build.VERSION.SDK_INT >= 24) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception error) {
            Log.w(TAG, "the foreground state did not clear", error);
        }
        if (notificationManager != null) {
            try {
                notificationManager.cancel(NOTIFICATION_ID);
            } catch (Exception error) {
                Log.w(TAG, "the media notification was already gone", error);
            }
        }
        stopSelf();
    }

    private void startForegroundCompat(Notification notification) {
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(
                    NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void setHeartbeat(boolean run) {
        if (run == heartbeatRunning) return;
        heartbeatRunning = run;
        main.removeCallbacks(heartbeat);
        if (run) main.postDelayed(heartbeat, HEARTBEAT_MS);
    }

    private void updateWakeLock(boolean hold) {
        try {
            if (hold) {
                if (wakeLock == null) {
                    PowerManager manager =
                            (PowerManager) getSystemService(Context.POWER_SERVICE);
                    if (manager == null) return;
                    wakeLock = manager.newWakeLock(
                            PowerManager.PARTIAL_WAKE_LOCK, WAKE_LOCK_TAG);
                    wakeLock.setReferenceCounted(false);
                }
                if (!wakeLock.isHeld()) wakeLock.acquire();
            } else if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception error) {
            Log.w(TAG, "the playback wake lock did not change", error);
        }
    }

    private void notifyNow() {
        if (!foreground || notificationManager == null) return;
        try {
            notificationManager.notify(NOTIFICATION_ID, buildNotification());
        } catch (Exception error) {
            Log.w(TAG, "the media notification did not refresh", error);
        }
    }

    private void pushMediaState() {
        MediaSession active = session;
        if (active == null) return;
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, "Spotifit")
                .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs);
        Bitmap cover = artwork;
        if (cover != null) {
            metadata.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cover);
            metadata.putBitmap(MediaMetadata.METADATA_KEY_ART, cover);
        }
        try {
            active.setMetadata(metadata.build());
            long actions = PlaybackState.ACTION_PLAY
                    | PlaybackState.ACTION_PAUSE
                    | PlaybackState.ACTION_PLAY_PAUSE
                    | PlaybackState.ACTION_SKIP_TO_NEXT
                    | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                    | PlaybackState.ACTION_STOP;
            active.setPlaybackState(new PlaybackState.Builder()
                    .setActions(actions)
                    .setState(
                            playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                            positionMs,
                            playing ? 1f : 0f)
                    .build());
        } catch (Exception error) {
            Log.w(TAG, "the media session state did not update", error);
        }
    }

    private PendingIntent actionIntent(String action, int requestCode) {
        Intent intent = new Intent(this, MediaActionReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(
                this,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @SuppressWarnings("deprecation")
    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this,
                0,
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        builder.setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title.isEmpty() ? "Spotifit" : title)
                .setContentText(artist)
                .setContentIntent(contentIntent)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setShowWhen(false)
                .setOngoing(playing)
                .setOnlyAlertOnce(true);

        if (artwork != null) builder.setLargeIcon(artwork);

        Notification.Action previous = new Notification.Action.Builder(
                android.R.drawable.ic_media_previous,
                "Précédent",
                actionIntent(ACTION_PREVIOUS, 1)).build();
        Notification.Action toggle = new Notification.Action.Builder(
                playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                playing ? "Pause" : "Lecture",
                actionIntent(ACTION_TOGGLE, 2)).build();
        Notification.Action next = new Notification.Action.Builder(
                android.R.drawable.ic_media_next,
                "Suivant",
                actionIntent(ACTION_NEXT, 3)).build();
        builder.addAction(previous).addAction(toggle).addAction(next);

        if (session != null) {
            Notification.MediaStyle style = new Notification.MediaStyle()
                    .setMediaSession(session.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2);
            builder.setStyle(style);
        }
        return builder.build();
    }

    private void loadArtwork(String next) {
        if (next.equals(artworkUrl)) return;
        artworkUrl = next;
        artwork = null;
        if (next.isEmpty()) return;
        artLoader.execute(() -> {
            final Bitmap bitmap = fetchBitmap(next);
            main.post(() -> {
                if (!next.equals(artworkUrl)) return;
                artwork = bitmap;
                if (instance != this) return;
                pushMediaState();
                notifyNow();
            });
        });
    }

    private static Bitmap fetchBitmap(String address) {
        HttpURLConnection connection = null;
        try {
            URL url = new URL(address);
            connection = (HttpURLConnection) url.openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", "Spotifit-Android");
            try (InputStream input = connection.getInputStream()) {
                Bitmap decoded = BitmapFactory.decodeStream(input);
                return scaleDown(decoded, 512);
            }
        } catch (Exception error) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static Bitmap scaleDown(Bitmap source, int max) {
        if (source == null) return null;
        int width = source.getWidth();
        int height = source.getHeight();
        int largest = Math.max(width, height);
        if (largest <= max || largest == 0) return source;
        float ratio = (float) max / (float) largest;
        int scaledWidth = Math.max(1, Math.round(width * ratio));
        int scaledHeight = Math.max(1, Math.round(height * ratio));
        return Bitmap.createScaledBitmap(source, scaledWidth, scaledHeight, true);
    }
}
