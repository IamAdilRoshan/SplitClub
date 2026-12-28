package com.splitclub.app;

import android.os.Build;
import android.view.HapticFeedbackConstants;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The phone's own touch feedback, so it feels like the rest of the phone and obeys its setting. */
@CapacitorPlugin(name = "Haptic")
public class HapticPlugin extends Plugin {

    @PluginMethod
    public void play(PluginCall call) {
        int feel = feel(call.getString("kind", "tick"));
        getActivity().runOnUiThread(() -> getBridge().getWebView().performHapticFeedback(feel));
        call.resolve();
    }

    private static int feel(String kind) {
        boolean named = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R; // Android 11 on
        switch (kind) {
            case "tap":
                return HapticFeedbackConstants.VIRTUAL_KEY;
            case "success":
                return named ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.VIRTUAL_KEY;
            case "error":
                return named ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS;
            default:
                return HapticFeedbackConstants.CLOCK_TICK;
        }
    }
}
