package com.ailesdelaliberte.aot;

import android.app.Activity;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Standalone fullscreen WebView activity hosting the offline Vite game bundle
 * over a virtual HTTPS origin (https://appassets.androidplatform.net/).
 */
public class MainActivity extends Activity {
    private static final String VIRTUAL_HOST = "appassets.androidplatform.net";
    private static final String VIRTUAL_ORIGIN = "https://" + VIRTUAL_HOST;
    private static final String ENTRY_URL = VIRTUAL_ORIGIN + "/index.html";
    private static final String WEB_ASSET_PREFIX = "web/";
    private static final int BG_COLOR = 0xFF0B0D12;

    private WebView webView;
    private Object backCallbackHandle;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        window.getDecorView().setBackgroundColor(BG_COLOR);

        if (Build.VERSION.SDK_INT >= 28) {
            Api28Helper.enableShortEdgesCutout(window);
        }

        webView = createConfiguredWebView();
        setContentView(webView);
        applyImmersiveFullscreen();

        if (Build.VERSION.SDK_INT >= 33) {
            backCallbackHandle = Api33BackHelper.register(this, this::dispatchEscapePause);
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(ENTRY_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyImmersiveFullscreen();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallbackHandle != null) {
            Api33BackHelper.unregister(this, backCallbackHandle);
            backCallbackHandle = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveFullscreen();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        dispatchEscapePause();
    }

    private WebView createConfiguredWebView() {
        WebView view = new WebView(this);
        view.setBackgroundColor(BG_COLOR);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        view.setHapticFeedbackEnabled(false);
        view.setFocusable(true);
        view.setFocusableInTouchMode(true);

        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);

        view.setWebChromeClient(new WebChromeClient());
        view.setWebViewClient(new OfflineAssetWebViewClient(getAssets()));
        return view;
    }

    private void dispatchEscapePause() {
        if (webView == null) {
            return;
        }
        webView.post(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                    "(function(){"
                        + "var o={code:'Escape',key:'Escape',bubbles:true,cancelable:true};"
                        + "window.dispatchEvent(new KeyboardEvent('keydown',o));"
                        + "window.dispatchEvent(new KeyboardEvent('keyup',o));"
                        + "})();",
                    null
                );
            }
        });
    }

    private void applyImmersiveFullscreen() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            Api30InsetsHelper.hideSystemBars(window);
        } else {
            applyLegacyImmersive(window);
        }
    }

    @SuppressWarnings("deprecation")
    private static void applyLegacyImmersive(Window window) {
        window.getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    private static final class OfflineAssetWebViewClient extends WebViewClient {
        private final AssetManager assets;

        OfflineAssetWebViewClient(AssetManager assets) {
            this.assets = assets;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request != null ? request.getUrl() : null;
            return !isVirtualOrigin(uri);
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request != null ? request.getUrl() : null;
            if (!isVirtualOrigin(uri)) {
                return emptyResponse(403, "Forbidden");
            }

            String relPath = sanitizeRelativePath(uri.getPath());
            if (relPath == null) {
                return emptyResponse(404, "Not Found");
            }

            String assetPath = WEB_ASSET_PREFIX + relPath;
            try {
                InputStream stream = assets.open(assetPath);
                MimeInfo mime = detectMimeType(relPath);
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", VIRTUAL_ORIGIN);
                headers.put("Cache-Control", "no-store");
                return new WebResourceResponse(
                    mime.mimeType,
                    mime.encoding,
                    200,
                    "OK",
                    headers,
                    stream
                );
            } catch (IOException e) {
                return emptyResponse(404, "Not Found");
            }
        }

        private static boolean isVirtualOrigin(Uri uri) {
            return uri != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && VIRTUAL_HOST.equalsIgnoreCase(uri.getHost());
        }

        private static String sanitizeRelativePath(String rawPath) {
            if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) {
                return "index.html";
            }
            if (rawPath.indexOf('\\') >= 0 || rawPath.indexOf('\0') >= 0) {
                return null;
            }
            String[] parts = rawPath.split("/");
            StringBuilder out = new StringBuilder();
            for (String part : parts) {
                if (part.isEmpty() || ".".equals(part)) {
                    continue;
                }
                if ("..".equals(part)) {
                    return null;
                }
                if (out.length() > 0) {
                    out.append('/');
                }
                out.append(part);
            }
            return out.length() == 0 ? "index.html" : out.toString();
        }

        private static MimeInfo detectMimeType(String path) {
            String lower = path.toLowerCase(Locale.ROOT);
            if (lower.endsWith(".html") || lower.endsWith(".htm")) {
                return new MimeInfo("text/html", "utf-8");
            }
            if (lower.endsWith(".js") || lower.endsWith(".mjs")) {
                return new MimeInfo("application/javascript", "utf-8");
            }
            if (lower.endsWith(".css")) {
                return new MimeInfo("text/css", "utf-8");
            }
            if (lower.endsWith(".png")) {
                return new MimeInfo("image/png", null);
            }
            if (lower.endsWith(".svg")) {
                return new MimeInfo("image/svg+xml", "utf-8");
            }
            if (lower.endsWith(".json")) {
                return new MimeInfo("application/json", "utf-8");
            }
            if (lower.endsWith(".wasm")) {
                return new MimeInfo("application/wasm", null);
            }
            if (lower.endsWith(".ico")) {
                return new MimeInfo("image/x-icon", null);
            }
            if (lower.endsWith(".webp")) {
                return new MimeInfo("image/webp", null);
            }
            if (lower.endsWith(".ogg")) {
                return new MimeInfo("audio/ogg", null);
            }
            if (lower.endsWith(".wav")) {
                return new MimeInfo("audio/wav", null);
            }
            if (lower.endsWith(".mp3")) {
                return new MimeInfo("audio/mpeg", null);
            }
            return new MimeInfo("application/octet-stream", null);
        }

        private static WebResourceResponse emptyResponse(int statusCode, String reason) {
            return new WebResourceResponse(
                "text/plain",
                "utf-8",
                statusCode,
                reason,
                null,
                new ByteArrayInputStream(new byte[0])
            );
        }

        private static final class MimeInfo {
            final String mimeType;
            final String encoding;

            MimeInfo(String mimeType, String encoding) {
                this.mimeType = mimeType;
                this.encoding = encoding;
            }
        }
    }

    private static final class Api28Helper {
        static void enableShortEdgesCutout(Window window) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }
    }

    private static final class Api30InsetsHelper {
        static void hideSystemBars(Window window) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(
                    WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars()
                );
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        }
    }

    private static final class Api33BackHelper {
        static Object register(Activity activity, Runnable onBack) {
            OnBackInvokedCallback callback = onBack::run;
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                callback
            );
            return callback;
        }

        static void unregister(Activity activity, Object handle) {
            if (handle instanceof OnBackInvokedCallback) {
                activity.getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(
                    (OnBackInvokedCallback) handle
                );
            }
        }
    }
}
