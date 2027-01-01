package zm.devchat.app;

import android.app.*;
import android.app.job.*;
import android.content.*;
import org.json.JSONObject;

// Opt-in, periodic checks. Android controls the actual interval and may defer
// jobs in Doze. Never put message text, names, or session tokens in notifications.
public final class InboxJob extends JobService {
    private static final String CHANNEL="devchat_messages", OWNER="owner", SINCE="since";
    private static final int JOB=181, NOTICE=182;
    static boolean foreground;
    private Thread running;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("inbox", MODE_PRIVATE);
    }
    static String origin(Context c) {
        if (DevChatRoute.PRIMARY.equals(BuildConfig.DEVCHAT_URL) &&
            c.getSharedPreferences("route",MODE_PRIVATE).getBoolean("relay",false)) return DevChatRoute.RELAY;
        return BuildConfig.DEVCHAT_URL;
    }
    static boolean enabled(Context c,String account) {
        return !account.isEmpty() && account.equals(prefs(c).getString(OWNER,""));
    }
    static void cancel(Context c) {
        prefs(c).edit().clear().apply();
        c.getSystemService(JobScheduler.class).cancel(JOB);
        clearNotice(c);
    }
    static void clearNotice(Context c) {
        c.getSystemService(NotificationManager.class).cancel(NOTICE);
        c.getSystemService(NotificationManager.class).cancel(NOTICE+1);
    }
    static boolean schedule(Context c,String account) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Messages",NotificationManager.IMPORTANCE_DEFAULT));
        if (!nm.areNotificationsEnabled() || nm.getNotificationChannel(CHANNEL).getImportance()==0) return false;
        JobScheduler jobs=c.getSystemService(JobScheduler.class);
        JobInfo previous=jobs.getPendingJob(JOB);
        if (previous==null || !previous.isPersisted()) {
            JobInfo job=new JobInfo.Builder(JOB,new ComponentName(c,InboxJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(15*60*1000L).build();
            try {
                if(jobs.schedule(job)!=JobScheduler.RESULT_SUCCESS)return false;
            } catch (IllegalStateException | SecurityException unavailable) { return false; }
        }
        if (!enabled(c,account)) prefs(c).edit().putString(OWNER,account).putLong(SINCE,System.currentTimeMillis()).apply();
        return true;
    }
    @Override public boolean onStartJob(JobParameters args) {
        String origin=origin(this);
        String account=prefs(this).getString(OWNER,""), cookie=DevChatApi.cookie(origin);
        if (account.isEmpty() || cookie.isEmpty() || foreground) return false;
        long since=prefs(this).getLong(SINCE,0);
        running=new Thread(()->{
            try {
                JSONObject data=DevChatApi.json(origin,"/api/inbox?since="+since,cookie);
                if (!account.equals(data.getString("account_id"))) return;
                long now=data.getLong("serverTime");
                int count=data.getInt("count");
                Thread owner=Thread.currentThread();
                postToMain(()->{
                    if(running!=owner || !enabled(this,account) || !origin.equals(origin(this)) || !cookie.equals(DevChatApi.cookie(origin))) return;
                    prefs(this).edit().putLong(SINCE,now).apply();
                    if(count>0 && !foreground) postNotice(this,count);
                });
            } catch (Exception ignored) {
                // Leave the previous checkpoint intact after a network failure.
            } finally {
                Thread owner=Thread.currentThread();
                postToMain(()->{if(running==owner){running=null;jobFinished(args,false);}});
            }
        },"DevChat inbox");
        running.start();
        return true;
    }
    private void postToMain(Runnable task) {
        new android.os.Handler(getMainLooper()).post(task);
    }
    static void postNotice(Context context,int count){
        NotificationManager nm=context.getSystemService(NotificationManager.class);
        if(!nm.areNotificationsEnabled())return;
        Intent open=new Intent(context,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap=PendingIntent.getActivity(context,0,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        String body=count==0?"Test notification on this phone.":count==1?"You have a new message":
            "You have "+(count>=100?"99+":String.valueOf(count))+" new messages";
        Notification n=new Notification.Builder(context,CHANNEL).setSmallIcon(R.drawable.ic_message)
            .setContentTitle("DevChat").setContentText(body).setNumber(count).setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setCategory(Notification.CATEGORY_MESSAGE).setContentIntent(tap).build();
        try { nm.notify(count==0?NOTICE+1:NOTICE,n); } catch(SecurityException ignored) { /* permission revoked */ }
    }
    @Override public boolean onStopJob(JobParameters args) {
        if(running!=null)running.interrupt();
        running=null;
        return false;
    }
}
