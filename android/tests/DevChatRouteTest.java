package zm.devchat.app;

import java.util.concurrent.atomic.AtomicInteger;

public class DevChatRouteTest {
    public static void main(String[] args) {
        String direct=DevChatRoute.PRIMARY, relay=DevChatRoute.RELAY;
        AtomicInteger probes=new AtomicInteger();
        assert direct.equals(DevChatRoute.select(direct,url->{probes.incrementAndGet();return true;},1000,500));
        assert probes.get()==1;
        assert relay.equals(DevChatRoute.select(direct,relay::equals,50,300));
        assert direct.equals(DevChatRoute.select(relay,direct::equals,50,300));
        assert relay.equals(DevChatRoute.select(relay,url->true,100,300));
        assert relay.equals(DevChatRoute.select(relay,url->false,50,300));
        assert relay.equals(DevChatRoute.select(direct,url->{
            if (url.equals(direct)) {
                try {Thread.sleep(1000);} catch(InterruptedException ignored) {}
                return false;
            }
            return true;
        },20,300));
        String other="https://example.org/";
        assert other.equals(DevChatRoute.select(other,url->{throw new AssertionError();},20,300));
        System.out.println("PASS: Android primary, timeout fallback, remembered route, offline, recovery and custom build isolation.");
    }
}
