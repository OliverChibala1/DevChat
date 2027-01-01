package zm.devchat.app;

import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;
import org.json.JSONException;

// Native downloads and inbox checks use the same WebView session. No second
// token store. Only fixed API paths are accepted, and redirects are rejected.
final class DevChatApi {
    static String cookie(String origin) {
        String value = CookieManager.getInstance().getCookie(origin);
        return value == null ? "" : value;
    }
    static boolean attachment(String path) {
        return path.matches("/api/attachment/(direct|group)/[1-9][0-9]{0,18}");
    }
    static byte[] read(String origin, String path, String session) throws IOException {
        if (!BuildConfig.DEVCHAT_URL.equals(origin) &&
            !(DevChatRoute.PRIMARY.equals(BuildConfig.DEVCHAT_URL) && DevChatRoute.RELAY.equals(origin)))
            throw new IOException("Invalid DevChat address");
        if (session.isEmpty() || !(path.matches("/api/inbox[?]since=[0-9]{1,16}") || attachment(path)))
            throw new IOException("Invalid session or resource");
        URL url = new URL(new URL(origin),path);
        HttpsURLConnection c = (HttpsURLConnection)url.openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        c.setUseCaches(false);
        c.setRequestProperty("Cookie",session);
        try {
            if (c.getResponseCode()!=200) throw new IOException("Request failed");
            int limit = attachment(path) ? 10*1024*1024 : 4*1024*1024;
            try (InputStream in=c.getInputStream(); ByteArrayOutputStream bytes=new ByteArrayOutputStream()) {
                byte[] buffer=new byte[16384];
                int count;
                while ((count=in.read(buffer))!=-1) {
                    if (bytes.size()+count > limit || Thread.currentThread().isInterrupted())
                        throw new IOException("Download interrupted or too large");
                    bytes.write(buffer,0,count);
                }
                return bytes.toByteArray();
            }
        } finally { c.disconnect(); }
    }
    static JSONObject json(String origin, String path, String cookie) throws IOException, JSONException {
        return new JSONObject(new String(read(origin,path,cookie),java.nio.charset.StandardCharsets.UTF_8));
    }
}
