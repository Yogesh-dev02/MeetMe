package io.github.yogeshdev02.meetme;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public final class MeetPushService extends FirebaseMessagingService {
    private static final String MESSAGES="meet_messages", ACTIVITY="meet_activity", CALLS="meet_calls";
    static void createChannels(Context context){
        NotificationManager nm=context.getSystemService(NotificationManager.class);
        NotificationChannel messages=new NotificationChannel(MESSAGES,"Messages",NotificationManager.IMPORTANCE_HIGH);
        NotificationChannel activity=new NotificationChannel(ACTIVITY,"Social activity",NotificationManager.IMPORTANCE_DEFAULT);
        NotificationChannel calls=new NotificationChannel(CALLS,"Incoming calls",NotificationManager.IMPORTANCE_HIGH);
        messages.enableVibration(true);calls.enableVibration(true);
        nm.createNotificationChannel(messages);nm.createNotificationChannel(activity);nm.createNotificationChannel(calls);
    }
    @Override public void onNewToken(String token){
        // An authenticated session re-registers the rotated token next time the app is opened.
        getSharedPreferences("meet_push",MODE_PRIVATE).edit().putString("token",token).apply();
    }
    @Override public void onMessageReceived(RemoteMessage message){
        SharedPreferences prefs=getSharedPreferences("meet_push",MODE_PRIVATE);
        Map<String,String> data=message.getData();
        String member=data.get("member");
        if(member==null || !member.equals(prefs.getString("member","")))return;
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return;
        NotificationManager manager=getSystemService(NotificationManager.class);
        if(!manager.areNotificationsEnabled())return;
        createChannels(this);
        String topic=data.get("topic");if(topic==null)topic="activity";
        boolean call="call".equals(topic),chat=false;
        String body;
        switch(topic){
            case "message": body="You have a new message";chat=true;break;
            case "photo": body="New photo in Messages";chat=true;break;
            case "video": body="New video in Messages";chat=true;break;
            case "music": body="New audio in Messages";chat=true;break;
            case "file": body="New file in Messages";chat=true;break;
            case "reaction": body="New message reaction";chat=true;break;
            case "call": body="Open Meet Me to respond to a call";chat=true;break;
            case "follow": body="You have a new follower";break;
            case "like": body="Someone liked your post";break;
            case "comment": body="New comment on your post";break;
            case "block": body="Account privacy update";break;
            case "test": body="The server delivered this test to your device";break;
            default: body="You have new activity";
        }
        String channel=call?CALLS:chat?MESSAGES:ACTIVITY;
        int identifier=call?3:chat?1:"test".equals(topic)?4:2;
        Intent open=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("meet_route",chat?"#messages":"#notifications");
        PendingIntent pending=PendingIntent.getActivity(this,identifier,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder=new Notification.Builder(this,channel)
            .setSmallIcon(R.drawable.ic_meet_notification).setContentTitle(call?"Incoming call · Meet Me":"Meet Me")
            .setContentText(body).setContentIntent(pending).setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setCategory(call?Notification.CATEGORY_CALL:chat?Notification.CATEGORY_MESSAGE:Notification.CATEGORY_SOCIAL);
        if(call)builder.setTimeoutAfter(35000);
        manager.notify(identifier,builder.build());
    }
}
