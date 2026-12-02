package com.splitclub.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens a UPI payment link in the app the user picks (GPay, PhonePe, Paytm...) and returns the
 * receipt that app sends back, e.g. "txnId=...&responseCode=00&Status=SUCCESS&txnRef=...".
 * Apps don't always send one, so an empty response means "unknown", not "failed".
 */
@CapacitorPlugin(name = "Upi")
public class UpiPlugin extends Plugin {

    @PluginMethod
    public void pay(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null || !uri.toLowerCase().startsWith("upi://pay")) {
            call.reject("Not a UPI payment link.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uri));
        try {
            startActivityForResult(call, Intent.createChooser(intent, "Pay with"), "payResult");
        } catch (ActivityNotFoundException e) {
            call.reject("No UPI app found on this phone.");
        }
    }

    @ActivityCallback
    private void payResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        String response = data == null ? null : data.getStringExtra("response");
        // A few apps put the fields in separate extras instead of one "response" string.
        if (response == null && data != null && data.getStringExtra("Status") != null) {
            response = "Status=" + data.getStringExtra("Status") + "&txnId=" + data.getStringExtra("txnId");
        }
        JSObject ret = new JSObject();
        ret.put("response", response == null ? "" : response);
        ret.put("resultCode", result.getResultCode());
        call.resolve(ret);
    }
}
