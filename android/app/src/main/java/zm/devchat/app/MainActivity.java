package zm.devchat.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private static final int MIC_REQUEST = 401, PHOTO_REQUEST = 402;
    private final Uri site = Uri.parse(BuildConfig.DEVCHAT_URL);
    private WebView web;
    private PermissionRequest pendingMic;
    private ValueCallback<Uri[]> pendingPhoto;

    private int port(Uri uri) { return uri.getPort() == -1 ? 443 : uri.getPort(); }
    private boolean trusted(Uri uri) {
        return uri != null && "https".equalsIgnoreCase(uri.getScheme())
            && site.getHost() != null && site.getHost().equalsIgnoreCase(uri.getHost())
            && port(site) == port(uri) && uri.getUserInfo() == null;
    }
    private void external(Uri uri) {
        if (uri != null && "https".equalsIgnoreCase(uri.getScheme())) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
            catch (Exception ex) { Toast.makeText(this, "No browser is available.", Toast.LENGTH_SHORT).show(); }
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff171e31);
        if (Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((view,insets) -> {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            view.setPadding(bars.left,bars.top,bars.right,bars.bottom); return insets;
        });
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportMultipleWindows(false); s.setJavaScriptCanOpenWindowsAutomatically(false);
        if(Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri=request.getUrl();
                if(!trusted(uri)) { if(request.isForMainFrame()) external(uri); return true; }
                if(request.isForMainFrame() && ("/signin-with-chatgpt".equals(uri.getPath()) || "/signout-with-chatgpt".equals(uri.getPath()))) { external(uri);return true; }
                return false;
            }
            @Override public void onPageFinished(WebView v,String url) { CookieManager.getInstance().flush(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!trusted(request.getOrigin()) || !trusted(Uri.parse(web.getUrl()==null?"":web.getUrl()))) { request.deny();return; }
                    ArrayList<String> needed = new ArrayList<>();
                    for(String resource:request.getResources()) {
                        String permission = permissionFor(resource);
                        if(permission==null){request.deny();return;}
                        if(checkSelfPermission(permission)!=PackageManager.PERMISSION_GRANTED && !needed.contains(permission))needed.add(permission);
                    }
                    if(needed.isEmpty())grantMedia(request);
                    else { if(pendingMic!=null){request.deny();return;}pendingMic=request;requestPermissions(needed.toArray(new String[0]),MIC_REQUEST); }
                });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) { if(pendingMic==request)pendingMic=null; }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if(!trusted(Uri.parse(view.getUrl()==null?"":view.getUrl()))){callback.onReceiveValue(null);return true;}
                if(pendingPhoto!=null)pendingPhoto.onReceiveValue(null);
                pendingPhoto=callback;
                Intent picker=params.createIntent();
                try{startActivityForResult(Intent.createChooser(picker,"Choose file"),PHOTO_REQUEST);}
                catch(Exception e){pendingPhoto=null;callback.onReceiveValue(null);Toast.makeText(MainActivity.this,"No file picker is available.",Toast.LENGTH_SHORT).show();}
                return true;
            }
        });
        if(state==null || web.restoreState(state)==null)web.loadUrl(BuildConfig.DEVCHAT_URL);
    }
    private String permissionFor(String resource) {
        if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))return Manifest.permission.RECORD_AUDIO;
        if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))return Manifest.permission.CAMERA;
        return null;
    }
    private void grantMedia(PermissionRequest request) {
        if(web==null || !trusted(request.getOrigin()) || !trusted(Uri.parse(web.getUrl()==null?"":web.getUrl()))) {request.deny();return;}
        for(String resource:request.getResources()){
            String p=permissionFor(resource);
            if(p==null||checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED){request.deny();return;}
        }
        request.grant(request.getResources());
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==MIC_REQUEST && pendingMic!=null){
            PermissionRequest request=pendingMic;pendingMic=null;
            grantMedia(request);
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==PHOTO_REQUEST&&pendingPhoto!=null){
            ValueCallback<Uri[]> callback=pendingPhoto;pendingPhoto=null;
            callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));
        }
    }
    @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
    @Override protected void onSaveInstanceState(Bundle state){if(web!=null)web.saveState(state);super.onSaveInstanceState(state);}
    @Override protected void onPause(){CookieManager.getInstance().flush();super.onPause();}
    @Override protected void onDestroy(){if(pendingMic!=null){pendingMic.deny();pendingMic=null;}if(pendingPhoto!=null){pendingPhoto.onReceiveValue(null);pendingPhoto=null;}if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
