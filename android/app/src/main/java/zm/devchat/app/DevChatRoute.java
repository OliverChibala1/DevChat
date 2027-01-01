package zm.devchat.app;

import java.io.IOException;
import java.net.URL;
import java.util.concurrent.*;
import java.util.function.Predicate;
import javax.net.ssl.HttpsURLConnection;

// Both addresses lead to the same Vercel app. Probe only a public resource,
// before opening the WebView. Never retry a message, login or upload.
final class DevChatRoute {
    static final String PRIMARY = "https://devchat-oliver.vercel.app/";
    static final String RELAY = "https://devchat.oliverchibala.workers.dev/";

    static String select(String previous, Predicate<String> reachable, int graceMs, int waitMs) {
        if (!PRIMARY.equals(previous) && !RELAY.equals(previous)) return previous;
        String other = PRIMARY.equals(previous) ? RELAY : PRIMARY;
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CompletionService<String> results = new ExecutorCompletionService<>(pool);
        try {
            results.submit(() -> reachable.test(previous) ? previous : null);
            Future<String> first = results.poll(graceMs, TimeUnit.MILLISECONDS);
            if (first != null && first.get() != null) return previous;
            results.submit(() -> reachable.test(other) ? other : null);
            long end = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(waitMs);
            for (int pending = first == null ? 2 : 1; pending > 0; pending--) {
                Future<String> result = results.poll(end - System.nanoTime(), TimeUnit.NANOSECONDS);
                if (result == null) break;
                String available = result.get();
                if (available != null) return available;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (ExecutionException ignored) {
            // The signed shell can still open offline using the last origin.
        } finally {
            pool.shutdownNow();
        }
        return previous;
    }

    static boolean reachable(String origin) {
        try {
            HttpsURLConnection c = (HttpsURLConnection)new URL(origin+"icon-192.png").openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setUseCaches(false);
                c.setConnectTimeout(4500);
                c.setReadTimeout(3500);
                c.setRequestMethod("HEAD");
                return c.getResponseCode() == 200 && "image/png".equalsIgnoreCase(c.getContentType());
            } finally { c.disconnect(); }
        } catch (IOException | RuntimeException e) { return false; }
    }
}
