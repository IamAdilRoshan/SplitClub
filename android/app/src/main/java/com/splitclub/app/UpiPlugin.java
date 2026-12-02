package com.splitclub.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import com.getcapacitor.JSArray;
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

    /** UPI apps on this phone (GPay, PhonePe...), for paying inside the app itself. */
    @PluginMethod
    public void apps(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent upi = new Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay"));
        JSArray list = new JSArray();
        for (ResolveInfo info : pm.queryIntentActivities(upi, 0)) {
            String pkg = info.activityInfo.packageName;
            if (pm.getLaunchIntentForPackage(pkg) == null) continue;
            JSObject app = new JSObject();
            app.put("id", pkg);
            app.put("name", info.loadLabel(pm).toString());
            list.put(app);
        }
        JSObject ret = new JSObject();
        ret.put("apps", list);
        call.resolve(ret);
    }

    /** Open a UPI app normally (its home screen), not as a payment request. */
    @PluginMethod
    public void open(PluginCall call) {
        String pkg = call.getString("id", "");
        Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(pkg);
        if (launch == null) {
            call.reject("That app isn't installed.");
            return;
        }
        getActivity().startActivity(launch);
        call.resolve();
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
