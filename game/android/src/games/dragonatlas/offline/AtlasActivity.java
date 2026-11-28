package games.dragonatlas.offline;

import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Locale;

public final class AtlasActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private WebView game;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(24, 45, 46));
        game = new WebView(this);
        frame.addView(game);
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 28) {
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                DisplayCutout cutout = insets.getDisplayCutout();
                view.setPadding(cutout == null ? 0 : cutout.getSafeInsetLeft(),
                        cutout == null ? 0 : cutout.getSafeInsetTop(),
                        cutout == null ? 0 : cutout.getSafeInsetRight(),
                        cutout == null ? 0 : cutout.getSafeInsetBottom());
                return insets;
            });
            frame.requestApplyInsets();
        }

        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        game.setWebViewClient(new LocalAssets(getAssets()));
        game.loadUrl(START);
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    public void onBackPressed() {
        game.evaluateJavascript("typeof window.atlasBack === 'function' && window.atlasBack() === true",
                handled -> {
                    if (!"true".equals(handled) && !isFinishing()) finish();
                });
    }

    @Override
    protected void onPause() {
        game.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        game.onResume();
    }

    @Override
    protected void onDestroy() {
        ((FrameLayout) game.getParent()).removeView(game);
        game.destroy();
        super.onDestroy();
    }

    private static final class LocalAssets extends WebViewClient {
        private final AssetManager assets;

        LocalAssets(AssetManager assets) {
            this.assets = assets;
        }

        private boolean belongsToGame(Uri uri) {
            return "https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority());
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !belongsToGame(request.getUrl());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (belongsToGame(uri) && "GET".equals(request.getMethod()) && path != null
                    && path.startsWith("/") && !path.contains("..") && !path.contains("\\")
                    && !path.contains("//")) {
                try {
                    InputStream data = assets.open(path.substring(1), AssetManager.ACCESS_STREAMING);
                    String type = mediaType(path);
                    String charset = type.startsWith("text/") || type.equals("application/javascript")
                            || type.equals("application/json") ? "UTF-8" : null;
                    return new WebResourceResponse(type, charset, data);
                } catch (IOException missingAsset) {
                    // A missing file is an offline 404, including optional browser requests.
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        private String mediaType(String path) {
            String suffix = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            switch (suffix) {
                case "js": return "application/javascript";
                case "css": return "text/css";
                case "html": return "text/html";
                case "svg": return "image/svg+xml";
                case "webp": return "image/webp";
                case "woff2": return "font/woff2";
                default:
                    String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(suffix);
                    return type == null ? "application/octet-stream" : type;
            }
        }
    }
}
