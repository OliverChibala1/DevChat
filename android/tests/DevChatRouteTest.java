package zm.devchat.app;

import java.util.concurrent.atomic.AtomicInteger;

public class DevChatRouteTest {
    public static void main(String[] args) {
        String direct=DevChatRoute.PRIMARY, relay=DevChatRoute.RELAY;
        AtomicInteger probes=new AtomicInteger();
        assert direct.equals(DevChatRoute.select(direct,url->{probes.incrementAndGet();return true;},1000,1000,1500));
        assert probes.get()==1;
        assert relay.equals(DevChatRoute.select(direct,relay::equals,50,50,350));
        assert direct.equals(DevChatRoute.select(relay,direct::equals,50,50,350));
        assert relay.equals(DevChatRoute.select(relay,url->true,100,100,400));
        assert relay.equals(DevChatRoute.select(relay,url->false,50,50,350));
        assert relay.equals(DevChatRoute.select(direct,url->{
            if (url.equals(direct)) {
                try {Thread.sleep(1000);} catch(InterruptedException ignored) {}
                return false;
            }
            return true;
        },20,20,320));
        // A working alternate address should not evict a signed-in session
        // when the preferred route answers within its preference window.
        java.util.concurrent.CountDownLatch alternate = new java.util.concurrent.CountDownLatch(1);
        assert direct.equals(DevChatRoute.select(direct,url->{
            if (url.equals(relay)) { alternate.countDown(); return true; }
            try { return alternate.await(1,java.util.concurrent.TimeUnit.SECONDS); }
            catch (InterruptedException e) { return false; }
        },10,1200,1400));
        assert alternate.getCount() == 0;
        assert direct.equals(DevChatRoute.select(direct,url->{
            try {Thread.sleep(2000);} catch (InterruptedException ignored) {}
            return false;
        },10,20,60));
        String other="https://example.org/";
        assert other.equals(DevChatRoute.select(other,url->{throw new AssertionError();},20,20,320));
        System.out.println("PASS: Android primary, timeout fallback, remembered route, offline, recovery and custom build isolation.");
    }
}
