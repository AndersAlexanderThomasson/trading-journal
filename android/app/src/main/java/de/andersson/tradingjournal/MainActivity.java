package de.andersson.tradingjournal;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Trading-Journal: WebView-Hülle. Die App-Dateien kommen aus den Assets
 * (über die reservierte Domain appassets.androidplatform.net, damit IndexedDB sicher funktioniert).
 * Netzwerk nur zu IBKR (Flex Web Service). Token/URLs werden nie geloggt.
 */
public class MainActivity extends Activity {
    private static final String BASE = "https://appassets.androidplatform.net/";
    private static final int REQ_FILE = 11, REQ_SAVE = 12;
    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private String pendingSave;
    private final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0E0F11"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] acc = p.getAcceptTypes();
                boolean img = acc != null && acc.length > 0 && acc[0] != null && acc[0].startsWith("image");
                i.setType(img ? "image/*" : "*/*");
                if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, img ? "Bild wählen" : "Datei wählen"), REQ_FILE);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true; // keine fremden Seiten im Journal öffnen
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!"appassets.androidplatform.net".equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
                try {
                    InputStream in = getAssets().open(path.substring(1));
                    String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "application/javascript"
                            : path.endsWith(".png") ? "image/png" : path.endsWith(".json") ? "application/json" : "application/octet-stream";
                    return new WebResourceResponse(mime, "UTF-8", in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "TJNative");
        setContentView(web);
        web.loadUrl(BASE + "index.html");
    }

    final class Bridge {
        /** HTTP-GET nur zu IBKR. Antwort asynchron an window.__tjHttp(id, status, body). */
        @JavascriptInterface
        public void http(final int id, final String url) {
            new Thread(() -> {
                int status = 0;
                String body;
                HttpURLConnection c = null;
                try {
                    URL u = new URL(url);
                    String h = u.getHost();
                    if (!"https".equals(u.getProtocol()) || !(h.equals("ndcdyn.interactivebrokers.com") || h.equals("gdcdyn.interactivebrokers.com")))
                        throw new Exception("Nur IBKR-Adressen erlaubt");
                    c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(30000);
                    c.setReadTimeout(120000);
                    c.setRequestProperty("User-Agent", "Java/TradingJournal");
                    status = c.getResponseCode();
                    InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                    body = in == null ? "" : read(in);
                } catch (Exception e) {
                    status = 0;
                    body = "Netzwerkfehler – Internetverbindung prüfen.";
                } finally {
                    if (c != null) c.disconnect();
                }
                final String js = "window.__tjHttp(" + id + "," + status + "," + JSONObject.quote(body) + ")";
                ui.post(() -> { if (web != null) web.evaluateJavascript(js, null); });
            }).start();
        }

        /** Datei speichern (Backup/CSV) über den System-Dialog. */
        @JavascriptInterface
        public void saveFile(final String name, final String mime, final String text) {
            ui.post(() -> {
                pendingSave = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, REQ_SAVE);
                } catch (Exception e) {
                    pendingSave = null;
                    js("window.__tjSaved(false,'kein Dateidialog verfügbar')");
                }
            });
        }
    }

    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    private void js(String code) {
        if (web != null) web.evaluateJavascript(code, null);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_FILE) {
            if (fileCb == null) return;
            Uri[] out = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    out = new Uri[n];
                    for (int i = 0; i < n; i++) out[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) out = new Uri[]{data.getData()};
            }
            fileCb.onReceiveValue(out);
            fileCb = null;
        } else if (req == REQ_SAVE) {
            String text = pendingSave;
            pendingSave = null;
            if (res != RESULT_OK || data == null || data.getData() == null || text == null) {
                js("window.__tjSaved(false)");
                return;
            }
            try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                os.write(text.getBytes(StandardCharsets.UTF_8));
                js("window.__tjSaved(true)");
            } catch (Exception e) {
                js("window.__tjSaved(false,'Schreibfehler')");
            }
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.handleBack ? window.handleBack() : 'idle')", value -> {
            String v = value == null ? "" : value.replace("\"", "");
            if ("handled".equals(v)) return;
            finish();
        });
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
