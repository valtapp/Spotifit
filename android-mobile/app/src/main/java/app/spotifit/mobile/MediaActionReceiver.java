package app.spotifit.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Sends the notification buttons to the web player. */
public class MediaActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (action == null) return;
        switch (action) {
            case MediaPlaybackService.ACTION_PLAY:
                MediaPlaybackService.dispatch("play");
                break;
            case MediaPlaybackService.ACTION_PAUSE:
                MediaPlaybackService.dispatch("pause");
                break;
            case MediaPlaybackService.ACTION_TOGGLE:
                MediaPlaybackService.dispatch("toggle");
                break;
            case MediaPlaybackService.ACTION_NEXT:
                MediaPlaybackService.dispatch("next");
                break;
            case MediaPlaybackService.ACTION_PREVIOUS:
                MediaPlaybackService.dispatch("previous");
                break;
            default:
                break;
        }
    }
}
