package com.posphone.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Methods the web page can call as window.PosNative (see assets/native_shim.js).
 * JavaScript calls arrive on a background thread, so UI work is posted to the main thread.
 */
public final class NativeBridge {

    private final MainActivity activity;
    private final WebView webView;
    private final Handler main = new Handler(Looper.getMainLooper());

    NativeBridge(MainActivity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    /** Opens the Android print dialog for the page on screen (the page's print CSS applies). */
    @JavascriptInterface
    public void print() {
        main.post(() -> {
            try {
                PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                String jobName = "Mobile Shop POS";
                printManager.print(jobName, webView.createPrintDocumentAdapter(jobName),
                        new PrintAttributes.Builder().build());
            } catch (Exception e) {
                toast("Printing is not available on this device");
            }
        });
    }

    /** Opens a web, mail, phone or WhatsApp link in the matching app. */
    @JavascriptInterface
    public void openExternal(String url) {
        main.post(() -> activity.openExternal(url));
    }

    /** Saves a file the page built (a data: URL) into Downloads. */
    @JavascriptInterface
    public void saveFile(String fileName, String dataUrl) {
        try {
            int comma = dataUrl.indexOf(',');
            if (!dataUrl.startsWith("data:") || comma < 0) {
                throw new IllegalArgumentException("unexpected file data");
            }
            String header = dataUrl.substring(5, comma);
            String mime = header.contains(";") ? header.substring(0, header.indexOf(';')) : header;
            if (mime.isEmpty()) {
                mime = "application/octet-stream";
            }
            byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
            String where = write(sanitize(fileName), mime, bytes);
            toast("Saved: " + where);
        } catch (Exception e) {
            toast("Could not save the file: " + e.getMessage());
        }
    }

    private String write(String name, String mime, byte[] bytes) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // Android 10+: write through MediaStore, so no storage permission is needed.
            ContentResolver resolver = activity.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, name);
            values.put(MediaStore.Downloads.MIME_TYPE, mime);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new Exception("no storage entry");
            }
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) {
                    throw new Exception("no output stream");
                }
                out.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, done, null, null);
            return "Downloads/" + name;
        }
        // Android 7-9: app-specific folder, which needs no storage permission.
        File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) {
            dir = activity.getFilesDir();
        }
        File file = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        return file.getAbsolutePath();
    }

    private static String sanitize(String name) {
        String clean = name == null ? "" : name.trim();
        if (clean.isEmpty()) {
            clean = "download";
        }
        return clean.replaceAll("[\\\\/:*?\"<>|]+", "_");
    }

    private void toast(String message) {
        main.post(() -> Toast.makeText(activity, message, Toast.LENGTH_LONG).show());
    }
}
