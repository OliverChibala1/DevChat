package zm.devchat.app;

import android.Manifest;
import android.provider.MediaStore;
import android.webkit.WebResourceResponse;
import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;
import org.json.JSONObject;
import org.json.JSONException;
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
    private Uri site;
    private Thread routeCheck;
    private WebView web;
    private PermissionRequest pendingMic;
    private ValueCallback<Uri[]> pendingPhoto;

    private static final int CAMERA_REQUEST=403, CAPTURE=404, SAVE=405, ALERTS=406;
    private Uri capture;
    private String pendingPath, downloadSession, account="", sharedText;
    private JavaScriptReplyProxy page;

    private void send(String type,String data) {
        if (page==null) return;
        try {
            page.postMessage(new JSONObject().put("type",type).put("value",data).toString());
        } catch (JSONException ignored) { }
    }
    private void onMessage(String raw,JavaScriptReplyProxy reply) {
        if (raw==null || raw.length()>32000) return;
        try {
            JSONObject event=new JSONObject(raw);
            String value=event.optString("value","");
            switch(event.getString("type")) {
                case "ready":
                    page=reply;
                    if (sharedText!=null) {send("incoming",sharedText); sharedText=null;}
                    break;
                case "session":
                    account=value;
                    CookieManager.getInstance().flush();
                    if(!InboxJob.enabled(this,account) || !InboxJob.schedule(this,account)) InboxJob.cancel(this);
                    alertStatus();
                    break;
                case "logout":
                    account="";
                    sharedText=null;
                    InboxJob.cancel(this);
                    break;
                case "browserAlerts":
                    if (!account.isEmpty()) external(site);
                    break;
                case "testAlerts":
                    if(InboxJob.enabled(this,account)) InboxJob.postNotice(this,0);
                    break;
                case "alerts":
                    if (account.isEmpty()) break;
                    if (InboxJob.enabled(this,account)) { InboxJob.cancel(this); alertStatus(); }
                    else if (Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},ALERTS);
                    else enableAlerts();
                    break;
                case "emoji":
                    if (!account.isEmpty()) EmojiPicker.open(this, code->send("emoji",code));
                    break;
                case "share":
                    if (!value.isEmpty() && !account.isEmpty()) {
                        Intent share=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,value);
                        startActivity(Intent.createChooser(share,"Share via"));
                    }
                    break;
                case "save":
                    if (!account.isEmpty() && pendingPath==null && DevChatApi.attachment(value)) {
                        String name=event.optString("name","attachment").replaceAll("[^a-zA-Z0-9._ ()-]","_");
                        if (name.isEmpty() || name.startsWith(".")) name="attachment"+name;
                        Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/octet-stream")
                            .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,name);
                        startActivityForResult(save,SAVE);
                        pendingPath=value;
                        downloadSession=DevChatApi.cookie(site.toString());
                    }
                    break;
            }
        } catch (JSONException | android.content.ActivityNotFoundException e) { notice("Action unavailable."); }
    }
    private void notice(String value){ Toast.makeText(this,value,Toast.LENGTH_SHORT).show(); }
    private void alertStatus(){
        boolean on=InboxJob.enabled(this,account);
        send("alerts",on ? "on" : "off");
    }
    private void enableAlerts(){
        if (account.isEmpty()) return;
        if (!InboxJob.schedule(this,account)) notice("Allow notifications in Android settings.");
        alertStatus();
    }
    private void receive(Intent intent){
        if (!Intent.ACTION_SEND.equals(intent.getAction()) || !"text/plain".equals(intent.getType())) return;
        CharSequence text=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if(text==null || text.length()==0) return;
        if(text.length()>4000){notice("Share up to 4,000 characters.");return;}
        if(page!=null)send("incoming",text.toString());
        else sharedText=text.toString();
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        receive(intent);
    }
    private void save(Uri output){
        String path=pendingPath, session=downloadSession;
        pendingPath=null;
        downloadSession=null;
        String origin=site.toString();
        if(output==null || !"content".equals(output.getScheme()) || !session.equals(DevChatApi.cookie(origin)))return;
        new Thread(()->{
            try {
                byte[] file=DevChatApi.read(origin,path,session);
                if (!session.equals(DevChatApi.cookie(origin))) return;
                try(OutputStream out=getContentResolver().openOutputStream(output,"wt")){
                    if(out==null)throw new IOException();
                    out.write(file);
                }
                runOnUiThread(()->notice("Saved to your device."));
            } catch(Exception e){runOnUiThread(()->notice("Could not save the attachment. Try again while online."));}
        },"DevChat download").start();
    }
    private void finishPicker(Uri[] result) {
        if(pendingPhoto!=null){pendingPhoto.onReceiveValue(result);pendingPhoto=null;}
        capture=null;
    }
    private void camera(){
        if(pendingPhoto==null)return;
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA_REQUEST);
            return;
        }
        try {
            File dir=new File(getCacheDir(),"capture");
            if(!dir.exists()&&!dir.mkdirs())throw new IOException();
            File[] old=dir.listFiles();
            if(old!=null)for(File f:old)if(f.lastModified()<System.currentTimeMillis()-86400000L) f.delete();
            File file=File.createTempFile("photo-",".jpg",dir);
            capture=FileProvider.getUriForFile(this,getPackageName()+".camera",file);
            Intent take=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,capture)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            take.setClipData(android.content.ClipData.newRawUri("photo",capture));
            startActivityForResult(take,CAPTURE);
        }catch(Exception problem){finishPicker(null);notice("Camera unavailable. Choose a photo from your gallery.");}
    }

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
        root.setBackgroundColor(0xff0c151c);
        if (Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((view,insets) -> {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            view.setPadding(bars.left,bars.top,bars.right,bars.bottom); return insets;
        });
        setContentView(root);
        receive(getIntent());
        String previous=InboxJob.origin(this);
        if(!DevChatRoute.PRIMARY.equals(BuildConfig.DEVCHAT_URL) || state!=null) {
            openShell(root,previous,state);
            return;
        }
        android.widget.ProgressBar progress=new android.widget.ProgressBar(this);
        progress.setContentDescription("Connecting to DevChat");
        root.addView(progress,new FrameLayout.LayoutParams(-2,-2,android.view.Gravity.CENTER));
        boolean signedIn=DevChatApi.cookie(previous).contains("__Host-devchat=");
        routeCheck=new Thread(()->{
            String selected=DevChatRoute.select(previous,DevChatRoute::reachable,signedIn);
            runOnUiThread(()->{
                if(isFinishing() || isDestroyed())return;
                if(selected.equals(previous)){
                    openShell(root,selected,null);
                    return;
                }
                // Never transfer a cookie, or silently reopen an old account from
                // a previous install on the other origin. Ask for a fresh login.
                InboxJob.cancel(this);
                String expired="__Host-devchat=; Path=/; Secure; HttpOnly; Max-Age=0; SameSite=Lax";
                CookieManager cookies=CookieManager.getInstance();
                cookies.setCookie(previous,expired);
                cookies.setCookie(selected,expired,ignored->{
                    if(isFinishing() || isDestroyed())return;
                    cookies.flush();
                    getSharedPreferences("route",MODE_PRIVATE).edit()
                        .putBoolean("relay",DevChatRoute.RELAY.equals(selected)).apply();
                    if(signedIn)notice("Connection changed. Sign in again to continue.");
                    openShell(root,selected,null);
                });
            });
        },"DevChat connection");
        routeCheck.start();
        // Initialize WebView in parallel, without loading a page or attaching
        // the native bridge until the trusted origin has been selected.
        web = new WebView(this);
    }
    private void openShell(FrameLayout root,String originUrl,Bundle state) {
        site=Uri.parse(originUrl);
        root.removeAllViews();
        if (web == null) web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportMultipleWindows(false); s.setJavaScriptCanOpenWindowsAutomatically(false);
        if(Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
            String origin="https://"+site.getAuthority();
            WebViewCompat.addWebMessageListener(web,"DevChatDevice",Collections.singleton(origin),
                (view,message,source,mainFrame,reply)->{
                    if(mainFrame && trusted(source) && view.getUrl()!=null && trusted(Uri.parse(view.getUrl())))
                        onMessage(message.getData(),reply);
                });
        } else notice("Update Android System WebView for sharing and device controls.");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){
                Uri uri=request.getUrl();
                if(trusted(uri) && "GET".equals(request.getMethod()))
                    return AppShell.get(getAssets(),uri.getEncodedPath());
                return null;
            }
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){ page=null; }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri=request.getUrl();
                if(!trusted(uri)) { if(request.isForMainFrame()) external(uri); return true; }
                if(request.isForMainFrame() && ("/signin-with-chatgpt".equals(uri.getPath()) || "/signout-with-chatgpt".equals(uri.getPath()))) { external(uri);return true; }
                // Keep API responses and downloaded files out of the bridge-enabled top frame.
                return request.isForMainFrame() && !("/".equals(uri.getPath()) || "/android/".equals(uri.getPath()));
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
                if(params.isCaptureEnabled()){camera();return true;}
                Intent picker=params.createIntent();
                try{startActivityForResult(Intent.createChooser(picker,"Choose file"),PHOTO_REQUEST);}
                catch(Exception e){pendingPhoto=null;callback.onReceiveValue(null);Toast.makeText(MainActivity.this,"No file picker is available.",Toast.LENGTH_SHORT).show();}
                return true;
            }
        });
        if(Build.VERSION.SDK_INT>=33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
        if(state==null || web.restoreState(state)==null)web.loadUrl(site.buildUpon().path("/android/").build().toString());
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
        if(code==CAMERA_REQUEST){
            if(results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED) camera();
            else finishPicker(null);
        }
        if(code==ALERTS)enableAlerts();
        if(code==MIC_REQUEST && pendingMic!=null){
            PermissionRequest request=pendingMic;pendingMic=null;
            grantMedia(request);
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==SAVE && pendingPath!=null)save(result==RESULT_OK&&data!=null?data.getData():null);
        if(request==CAPTURE && pendingPhoto!=null){
            if(capture!=null)revokeUriPermission(capture,Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
            finishPicker(result==RESULT_OK && capture!=null?new Uri[]{capture}:null);
        }
        if(request==PHOTO_REQUEST&&pendingPhoto!=null){
            ValueCallback<Uri[]> callback=pendingPhoto;pendingPhoto=null;
            callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));
        }
    }
    // The IME consumes Back first. DevChat records panels, tabs and chats
    // in WebView history, leaving the root available for an intentional exit.
    private void navigateBack() {
        if(web!=null && web.canGoBack()) web.goBack();
        else finish();
    }
    @Override public void onBackPressed(){navigateBack();}
    @Override protected void onSaveInstanceState(Bundle state){if(web!=null)web.saveState(state);super.onSaveInstanceState(state);}
    @Override protected void onResume(){super.onResume();InboxJob.foreground=true;InboxJob.clearNotice(this);
        if(InboxJob.enabled(this,account) && !InboxJob.schedule(this,account)){
            InboxJob.cancel(this);
            alertStatus();
        }
    }
    @Override protected void onPause(){InboxJob.foreground=false;CookieManager.getInstance().flush();super.onPause();}
    @Override protected void onDestroy(){if(routeCheck!=null)routeCheck.interrupt();page=null;if(pendingMic!=null){pendingMic.deny();pendingMic=null;}if(pendingPhoto!=null){pendingPhoto.onReceiveValue(null);pendingPhoto=null;}if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
