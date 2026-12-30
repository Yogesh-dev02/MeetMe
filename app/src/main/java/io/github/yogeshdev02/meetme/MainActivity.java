package io.github.yogeshdev02.meetme;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.NotificationManager;
import android.os.Build;
import android.provider.MediaStore;
import android.content.pm.PackageManager;
import androidx.core.content.FileProvider;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.*;

public class MainActivity extends Activity {
    private static final String HOME = "https://meetme-community.pages.dev/";
    private static final int CAPTURE = 10;
    private static final int NOTIFY_PERMISSION = 43;
    private Uri captureUri;
    private java.io.File captureFile;
    private boolean requestingPush;
    private boolean pushFailed;
    private int pushGeneration;
    private boolean trustedOrigin(Uri url) {
        return url!=null && "https".equals(url.getScheme()) && "meetme-community.pages.dev".equals(url.getHost())
            && (url.getPort()==-1 || url.getPort()==443) && url.getUserInfo()==null;
    }
    private boolean apk(Uri url) {
        return trustedOrigin(url) && url.getPath()!=null && url.getPath().matches("/Meet-Me-[0-9]+(\\.[0-9]+){1,2}\\.apk");
    }
    private boolean lowMemory() {
        ActivityManager am=(ActivityManager)getSystemService(ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();
        am.getMemoryInfo(info);
        return am.isLowRamDevice() || info.totalMem<=2500L*1024L*1024L;
    }
    private SharedPreferences pushPrefs(){return getSharedPreferences("meet_push", MODE_PRIVATE);}
    private boolean pushConfigured(){return !FirebaseApp.getApps(this).isEmpty();}
    private boolean notificationsAllowed(){
        return (Build.VERSION.SDK_INT<33 || checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)
            && getSystemService(NotificationManager.class).areNotificationsEnabled();
    }
    private void requestPushToken(){
        if(!pushConfigured()||requestingPush||!notificationsAllowed())return;
        requestingPush=true;pushFailed=false;
        final int requestGeneration=pushGeneration;
        try{
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(this, task->{
                if(requestGeneration!=pushGeneration)return;
                requestingPush=false;
                if(task.isSuccessful() && task.getResult()!=null)pushPrefs().edit().putString("token",task.getResult()).apply();
                else pushFailed=true;
            });
        }catch(Exception e){requestingPush=false;pushFailed=true;}
    }
    private String pushCommand(String payload){
        JSONObject reply=new JSONObject();
        try{
            JSONObject command=new JSONObject(payload==null?"{}":payload);
            String action=command.optString("action");
            if("disable".equals(action)){
                pushGeneration++;requestingPush=false;pushFailed=false;pushPrefs().edit().remove("member").apply();
                getSystemService(NotificationManager.class).cancelAll();
                // Keep the installation token for later explicit re-enable; local owner is cleared immediately.
                reply.put("state","disabled");return reply.toString();
            }
            if(!pushConfigured()){reply.put("state","unconfigured");return reply.toString();}
            if("enable".equals(action)){
                pushFailed=false;
                if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                    requestingPush=true;requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},NOTIFY_PERMISSION);
                } else if(notificationsAllowed())requestPushToken();
            }
            String token=pushPrefs().getString("token","");
            if("register".equals(action)){
                String member=command.optString("member");
                if(!notificationsAllowed()||token.isEmpty()||!member.matches("[0-9a-fA-F-]{36}")){reply.put("state","denied");return reply.toString();}
                pushPrefs().edit().putString("member",member).apply();
                reply.put("state","registered");return reply.toString();
            }
            
            if(!token.isEmpty())reply.put("token",token);
            reply.put("state",requestingPush?"pending":!notificationsAllowed()?"denied":pushFailed?"failed":token.isEmpty()?"pending":"ready");
        }catch(Exception e){try{reply.put("state","failed");}catch(Exception ignored){}}
        return reply.toString();
    }
    private void showExternal(Uri url){
        try{startActivity(new Intent(Intent.ACTION_VIEW,url));}
        catch(ActivityNotFoundException ignored){Toast.makeText(this,"Open in a browser to download",Toast.LENGTH_SHORT).show();}
    }
    private String route(Intent intent){
        String path=intent==null?null:intent.getStringExtra("meet_route");
        return "#messages".equals(path)||"#notifications".equals(path)?path:"";
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);setIntent(intent);
        String path=route(intent);
        if(!path.isEmpty()&&web!=null){
            if(inApp())web.evaluateJavascript("location.hash="+JSONObject.quote(path),null);
            else web.loadUrl(HOME+path);
        }
    }
    private static final int PICK = 9;
    private ValueCallback<Uri[]> result;
    private WebView web;
    private PermissionRequest request;
    private String[] allowed;
    private boolean inApp(){
        return web!=null && web.getUrl()!=null && trusted(Uri.parse(web.getUrl()));
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code==NOTIFY_PERMISSION){
            requestingPush=false;
            if(notificationsAllowed())requestPushToken();
            return;
        }
        if(code!=42 || request==null)return;
        PermissionRequest pending=request;
        request=null;
        boolean ok=inApp() && grants.length==allowed.length;
        for(int grant:grants)ok &= grant==android.content.pm.PackageManager.PERMISSION_GRANTED;
        if(ok)pending.grant(allowed);else pending.deny();
    }
    private ProgressBar loading;
    private Button retry;
    private boolean trusted(Uri url) {
        return trustedOrigin(url) && (url.getPath()==null || url.getPath().isEmpty() || "/".equals(url.getPath()) || "/index.html".equals(url.getPath()));
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        web = new WebView(this);
        web.setBackgroundColor(0xFFF7F7FE);
        WebSettings prefs = web.getSettings();
        prefs.setJavaScriptEnabled(true);
        prefs.setUserAgentString(prefs.getUserAgentString()+" MeetMeAndroid/"+BuildConfig.VERSION_NAME+" MeetMeCode/"+BuildConfig.VERSION_CODE+(lowMemory()?" MeetMeLite/1":""));
        prefs.setMediaPlaybackRequiresUserGesture(false);
        prefs.setDomStorageEnabled(true);
        prefs.setAllowFileAccess(false);
        prefs.setAllowContentAccess(false);
        prefs.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        loading = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        retry = new Button(this);
        retry.setText("Connection unavailable · Tap to retry");
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(v->web.loadUrl(HOME+route(getIntent())));
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        root.addView(loading,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
        root.addView(retry,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
        setContentView(root);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                Uri url=req.getUrl();
                if(req.isForMainFrame() && req.hasGesture() && inApp() && apk(url)){showExternal(url);return true;}
                if(trusted(url))return false;
                if(req.isForMainFrame() && req.hasGesture() && inApp() && "meetmeshare".equals(url.getScheme()) && "send".equals(url.getHost())){
                    String link=url.getQueryParameter("url");
                    if(link!=null && link.startsWith(HOME) && trusted(Uri.parse(link))){
                        startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                            .setType("text/plain").putExtra(Intent.EXTRA_TEXT,link),"Share Meet Me"));
                    }
                    return true;
                }
                if(req.isForMainFrame() && req.hasGesture() && "https".equals(url.getScheme())){
                    showExternal(url);
                }
                return true;
            }
            @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
                web.setVisibility(View.VISIBLE);
                retry.setVisibility(View.GONE);
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError err){
                if(req.isForMainFrame()){
                    web.setVisibility(View.GONE);
                    retry.setVisibility(View.VISIBLE);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onJsPrompt(WebView v,String origin,String message,String data,JsPromptResult reply){
                if("MeetMe.Push".equals(message)){
                    reply.confirm(inApp()&&origin!=null&&trustedOrigin(Uri.parse(origin))?pushCommand(data):"{\"state\":\"denied\"}");
                    return true;
                }
                if (!"MeetMe.SavePhoto".equals(message)) return false;
                if(!inApp() || origin==null || !trustedOrigin(Uri.parse(origin)) || data==null ||
                    data.length()>5500000 || saving || pendingPhoto!=null){
                    reply.confirm("busy");return true;
                }
                saving=true;
                reply.confirm("queued");
                new Thread(()->{
                    try{
                        byte[] bytes=android.util.Base64.decode(data,android.util.Base64.DEFAULT);
                        android.graphics.BitmapFactory.Options opts=new android.graphics.BitmapFactory.Options();
                        opts.inJustDecodeBounds=true;
                        android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
                        String mime=opts.outMimeType;
                        if(opts.outWidth<1 || opts.outHeight<1 || opts.outWidth>12000 || opts.outHeight>12000 ||
                          !("image/jpeg".equals(mime)||"image/png".equals(mime)||"image/webp".equals(mime)))throw new java.io.IOException();
                        String name="MeetMe-"+System.currentTimeMillis()+("." + ("image/jpeg".equals(mime)?"jpg":mime.substring(6)));
                        if(android.os.Build.VERSION.SDK_INT<29){
                            runOnUiThread(()->{
                                pendingPhoto=bytes;
                                try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                                    .addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,name),77);}
                                catch(Exception e){pendingPhoto=null;finishSave("Choose a file manager to save photos");}
                            });
                            return;
                        }
                        ContentValues meta=new ContentValues();
                        meta.put("_display_name",name);meta.put("mime_type",mime);
                        meta.put("relative_path","Pictures/Meet Me");meta.put("is_pending",1);
                        Uri uri=getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI,meta);
                        if(uri==null)throw new java.io.IOException();
                        try{
                            writePhoto(uri,bytes);
                            meta.clear();meta.put("is_pending",0);
                            if(getContentResolver().update(uri,meta,null,null)!=1)throw new java.io.IOException();
                        }catch(Exception e){getContentResolver().delete(uri,null,null);throw e;}
                        finishSave("Saved to Pictures / Meet Me");
                    }catch(Exception e){finishSave("Could not save photo. Check free space.");}
                }).start();
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest req){
                if(!inApp() || !trustedOrigin(req.getOrigin()) || request!=null){req.deny();return;}
                String[] resources=req.getResources();
                String[] permissions=new String[resources.length];
                for(int i=0;i<resources.length;i++){
                    if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[i]))permissions[i]=android.Manifest.permission.RECORD_AUDIO;
                    else if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[i]))permissions[i]=android.Manifest.permission.CAMERA;
                    else {req.deny();return;}
                }
                request=req;
                allowed=resources;
                requestPermissions(permissions,42);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req){
                if(request==req)request=null;
            }
            @Override public void onProgressChanged(WebView v,int p){
                loading.setProgress(p);
                loading.setVisibility(p>=100?View.GONE:View.VISIBLE);
            }
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(result!=null){result.onReceiveValue(null);result=null;}
                if(v.getUrl()==null || !trusted(Uri.parse(v.getUrl())))return false;
                result=cb;
                try{
                    if(params.isCaptureEnabled()&&java.util.Arrays.stream(params.getAcceptTypes()).anyMatch(t->t.startsWith("image/"))){
                        java.io.File directory=new java.io.File(getCacheDir(),"camera");directory.mkdirs();
                        captureFile=java.io.File.createTempFile("meet-capture-", ".jpg",directory);
                        captureUri=FileProvider.getUriForFile(MainActivity.this,getPackageName()+".photos",captureFile);
                        Intent camera=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,captureUri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                        camera.setClipData(ClipData.newRawUri("MeetMe photo",captureUri));
                        try{startActivityForResult(camera,CAPTURE);return true;}
                        catch(Exception ignored){captureFile.delete();captureFile=null;captureUri=null;}
                    }
                    String[] accept=params.getAcceptTypes();
                    String type=accept.length==1&&accept[0].contains("/")?accept[0]:"*/*";
                    Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type);
                    startActivityForResult(picker,PICK);
                }
                catch(Exception e){result=null;return false;}
                return true;
            }
        });
        web.setDownloadListener((url,ua,content,mime,length)->{
            Uri uri=Uri.parse(url);
            if(inApp()&&apk(uri))showExternal(uri);
        });
        // Clean old temporary camera captures, never gallery files or a fresh selection.
        java.io.File[] old=new java.io.File(getCacheDir(),"camera").listFiles((d,name)->name.startsWith("meet-capture-"));
        if(old!=null)for(java.io.File file:old)if(System.currentTimeMillis()-file.lastModified()>24L*60*60*1000)file.delete();
        MeetPushService.createChannels(this);
        web.loadUrl(HOME+route(getIntent()));
    }
    private boolean saving;
    private byte[] pendingPhoto;
    private void writePhoto(Uri uri,byte[] data)throws java.io.IOException{
        try(java.io.OutputStream out=getContentResolver().openOutputStream(uri)){
            if(out==null)throw new java.io.IOException();
            out.write(data);
        }
    }
    private void finishSave(String msg){
        runOnUiThread(()->{saving=false;Toast.makeText(this,msg,Toast.LENGTH_SHORT).show();});
    }
    // A single selection can arrive in ClipData with no top-level data URI.
    private static Uri pickedUri(int status, Intent intent) {
        if (status != RESULT_OK || intent == null) return null;
        Uri uri = intent.getData();
        if (uri == null) {
            ClipData clip = intent.getClipData();
            if (clip == null || clip.getItemCount() != 1) return null;
            uri = clip.getItemAt(0).getUri();
        }
        return uri != null && "content".equals(uri.getScheme()) ? uri : null;
    }
    @Override protected void onActivityResult(int code,int status,Intent intent){
        super.onActivityResult(code,status,intent);
        if(code==77){
            byte[] bytes=pendingPhoto;pendingPhoto=null;
            Uri uri=status==RESULT_OK && intent!=null?intent.getData():null;
            if(bytes==null||uri==null||!"content".equals(uri.getScheme())){finishSave("Save cancelled");return;}
            new Thread(()->{try{writePhoto(uri,bytes);finishSave("Photo saved");}
                catch(Exception e){finishSave("Photo could not be saved");}}).start();
            return;
        }
        if(code==CAPTURE){
            Uri uri=status==RESULT_OK && captureFile!=null && captureFile.length()>0?captureUri:null;
            if(result!=null){result.onReceiveValue(uri==null?null:new Uri[]{uri});result=null;}
            if(uri==null&&captureFile!=null)captureFile.delete();
            captureFile=null;captureUri=null;return;
        }
        if(code!=PICK||result==null)return;
        Uri data=pickedUri(status,intent);
        ValueCallback<Uri[]> callback=result;
        result=null;
        callback.onReceiveValue(data==null?null:new Uri[]{data});
    }
    @Override public void onBackPressed(){
        if(web.getVisibility()!=View.VISIBLE){finish();return;}
        web.evaluateJavascript("(function(){if(window.meetBack)return window.meetBack();return false})()",ans->{
            if(!"true".equals(ans))finish();
        });
    }
    @Override protected void onDestroy(){
        if(result!=null)result.onReceiveValue(null);
        if(web!=null){web.stopLoading();web.destroy();}
        super.onDestroy();
    }
}