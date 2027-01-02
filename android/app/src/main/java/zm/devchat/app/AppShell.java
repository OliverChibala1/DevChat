package zm.devchat.app;

import android.content.res.AssetManager;
import android.webkit.WebResourceResponse;
import java.io.IOException;
import java.io.ByteArrayInputStream;
import java.util.HashMap;

// Only these read-only resources can be answered from the signed APK.
// API requests, cookies and user media remain on the configured HTTPS origin.
final class AppShell {
    static WebResourceResponse get(AssetManager assets, String path) {
        String file, mime;
        switch (path) {
            case "/android/":
            case "/": file = "index.html"; mime = "text/html"; break;
            case "/android/app.js": file = "app.js"; mime = "text/javascript"; break;
            case "/android/style.css": file = "style.css"; mime = "text/css"; break;
            case "/manifest.webmanifest": file = "manifest.webmanifest"; mime = "application/manifest+json"; break;
            case "/maskable-192.png":
            case "/maskable-512.png":
            case "/favicon.png":
            case "/icon-192.png":
            case "/icon-512.png": file = path.substring(1); mime = "image/png"; break;
            default: return null;
        }
        HashMap<String,String> headers = new HashMap<>();
        headers.put("Cache-Control","no-store");
        headers.put("X-Content-Type-Options","nosniff");
        headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'");
        try {
            return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "utf-8",
                200, "OK", headers, assets.open("shell/" + file));
        } catch (IOException missing) {
            return new WebResourceResponse("text/plain","utf-8",500,"Missing asset",
                headers,new ByteArrayInputStream("Please reinstall DevChat.".getBytes()));
        }
    }
}
