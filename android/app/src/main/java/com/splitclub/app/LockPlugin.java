package com.splitclub.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager.Authenticators;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Asks for the phone's own fingerprint, face or passcode. The app never sees any of them. */
@CapacitorPlugin(name = "ScreenLock")
public class LockPlugin extends Plugin {

    private static final String TITLE = "Unlock SplitClub";

    private KeyguardManager keyguard() {
        return getContext().getSystemService(KeyguardManager.class);
    }

    /** Whether this phone has a screen lock at all. */
    @PluginMethod
    public void secure(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("secure", keyguard().isDeviceSecure());
        call.resolve(ret);
    }

    /** Resolves once the owner has proved it's them; rejects if they back out. */
    @PluginMethod
    public void unlock(PluginCall call) {
        if (!keyguard().isDeviceSecure()) {
            call.reject("No screen lock on this phone.");
            return;
        }
        // Before Android 11 the system's own lock screen does the asking.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            Intent intent = keyguard().createConfirmDeviceCredentialIntent(TITLE, null);
            startActivityForResult(call, intent, "unlockResult");
            return;
        }
        getActivity().runOnUiThread(() ->
            new BiometricPrompt.Builder(getActivity())
                .setTitle(TITLE)
                // Fingerprint or face, with the phone's passcode as the fallback.
                .setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK | Authenticators.DEVICE_CREDENTIAL)
                .build()
                .authenticate(
                    new CancellationSignal(),
                    getActivity().getMainExecutor(),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                            call.resolve();
                        }

                        @Override
                        public void onAuthenticationError(int code, CharSequence message) {
                            call.reject(message.toString());
                        }
                    }
                )
        );
    }

    @ActivityCallback
    private void unlockResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK) call.resolve();
        else call.reject("Not unlocked.");
    }
}
