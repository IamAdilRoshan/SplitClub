package com.splitclub.app;

import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * A picture shared to SplitClub from another app: a bill photo, a payment screenshot. It is
 * copied into the app's cache straight away, because the right to read it ends with the share,
 * and the web side is told where the copy is. The event is held until the page listens, so a
 * share that starts the app from closed isn't missed.
 */
@CapacitorPlugin(name = "SharedImage")
public class ShareInPlugin extends Plugin {

    /** Bigger than any phone photo; stops a share from filling the phone's storage. */
    private static final long MAX_BYTES = 30L * 1024 * 1024;

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        // Opening SplitClub from Recents hands back the share that first started it.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String type = intent.getType();
        Uri uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
        if (type == null || !type.startsWith("image/") || uri == null) return;
        // Handled once: the same intent comes back if the page reloads.
        intent.setAction(null);

        // Only a picture another app offers: never a file path, and never one of our own files,
        // which any app could otherwise ask us to read.
        String authority = uri.getAuthority();
        if (!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())
                || authority == null
                || authority.startsWith(getContext().getPackageName())) {
            failed();
            return;
        }
        clearCopies();
        File file = new File(getContext().getCacheDir(), "shared." + extension(type));
        try (InputStream in = getContext().getContentResolver().openInputStream(uri);
             OutputStream out = new FileOutputStream(file)) {
            if (in == null) throw new IOException("No picture in the share");
            byte[] buf = new byte[64 * 1024];
            long total = 0;
            for (int n; (n = in.read(buf)) > 0; ) {
                total += n;
                if (total > MAX_BYTES) throw new IOException("Picture too big");
                out.write(buf, 0, n);
            }
        } catch (Exception e) {
            file.delete();
            failed();
            return;
        }
        JSObject shared = new JSObject();
        shared.put("path", file.getAbsolutePath());
        notifyListeners("image", shared, true);
    }

    /** Called once the picture is read: a payment screenshot shows names and UPI IDs. */
    @PluginMethod
    public void clear(PluginCall call) {
        clearCopies();
        call.resolve();
    }

    private void clearCopies() {
        File[] old = getContext().getCacheDir().listFiles((dir, name) -> name.startsWith("shared."));
        if (old != null) for (File f : old) f.delete();
    }

    private void failed() {
        JSObject failed = new JSObject();
        failed.put("error", "Couldn't open that picture.");
        notifyListeners("image", failed, true);
    }

    /** The copy's name comes from this fixed list, never from the sending app. */
    private static String extension(String type) {
        switch (type) {
            case "image/jpeg":
                return "jpg";
            case "image/png":
                return "png";
            case "image/webp":
                return "webp";
            case "image/heic":
            case "image/heif":
                return "heic";
            default:
                return "img";
        }
    }
}
