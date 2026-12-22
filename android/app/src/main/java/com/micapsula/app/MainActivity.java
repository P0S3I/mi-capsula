package com.micapsula.app;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    private static final int PICK = 1, SAVE = 2, PERM = 3;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private String saving;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Reminder.channels(this);
        web = new WebView(this);
        web.setBackgroundColor(0xFFFFE1DA);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String p = u.getPath() == null || u.getPath().length() < 2 ? "index.html" : u.getPath().substring(1);
                try { return new WebResourceResponse(mime(p), "utf-8", getAssets().open(p)); }
                catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0])); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException ignored) { }
                return true; // nunca se abre otra página dentro de la app
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK); }
                catch (ActivityNotFoundException e) { picker = null; return false; }
                return true;
            }
        });
        web.loadUrl(HOME);
    }
    private static String mime(String p) {
        return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".png") ? "image/png" : "application/json";
    }
    @Override protected void onResume() { super.onResume(); web.evaluateJavascript("window.onNativeResume&&onNativeResume()", null); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    @Override protected void onActivityResult(int code, int res, Intent i) {
        Uri u = res == RESULT_OK && i != null ? i.getData() : null;
        if (code == PICK && picker != null) { picker.onReceiveValue(u == null ? null : new Uri[]{u}); picker = null; }
        if (code == SAVE && u != null && saving != null) {
            String msg = "Respaldo guardado.";
            try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(saving.getBytes(StandardCharsets.UTF_8)); }
            catch (Exception e) { msg = "No se pudo guardar el respaldo. Prueba en otra carpeta."; }
            android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_LONG).show();
        }
        if (code == SAVE) saving = null;
    }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code == PERM && r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) nextPermission();
    }
    private boolean canNotify() { return getSystemService(NotificationManager.class).areNotificationsEnabled(); }
    private boolean canFull() { return Build.VERSION.SDK_INT < 34 || !Reminder.isAlarm(this) || getSystemService(NotificationManager.class).canUseFullScreenIntent(); }
    private void nextPermission() {
        Uri me = Uri.parse("package:" + getPackageName());
        SharedPreferences s = Reminder.prefs(this);
        try {
            if (!canNotify()) {
                if (Build.VERSION.SDK_INT >= 33 && (!s.getBoolean("asked", false) || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
                    s.edit().putBoolean("asked", true).apply();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, PERM);
                } else startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
            } else if (!Reminder.canExact(this)) startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, me));
            else if (!canFull()) startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, me));
        } catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me)); }
    }

    private class Bridge {
        @JavascriptInterface public void setReminder(String json) { try { Reminder.save(MainActivity.this, json); } catch (Exception e) { android.util.Log.w("capsula", "recordatorio", e); } }
        @JavascriptInterface public String takePending() { return Reminder.takePending(MainActivity.this); }
        @JavascriptInterface public boolean canRemind() { return canNotify() && Reminder.canExact(MainActivity.this) && canFull(); }
        @JavascriptInterface public void askPermission() { runOnUiThread(MainActivity.this::nextPermission); }
        @JavascriptInterface public void saveFile(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE); }
                catch (ActivityNotFoundException e) { saving = null; }
            });
        }
    }
}
