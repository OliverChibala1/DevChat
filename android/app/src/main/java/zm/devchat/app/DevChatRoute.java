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

    // Start the fallback while the first route is still being checked. A signed-in
    // session keeps its full preference window, even if the relay answers first.
    static String select(String previous, Predicate<String> reachable, boolean signedIn) {
        return select(previous, reachable, 600, signedIn ? 4500 : 1000, signedIn ? 5000 : 3500);
    }

    static String select(String previous, Predicate<String> reachable, int delayMs, int preferMs, int totalMs) {
        if (!PRIMARY.equals(previous) && !RELAY.equals(previous)) return previous;
        String other = PRIMARY.equals(previous) ? RELAY : PRIMARY;
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CompletionService<String> results = new ExecutorCompletionService<>(pool);
        try {
            long start = System.nanoTime();
            long deadline = start + TimeUnit.MILLISECONDS.toNanos(totalMs);
            Future<String> preferred = results.submit(() -> reachable.test(previous) ? previous : null);
            Future<String> first = results.poll(delayMs, TimeUnit.MILLISECONDS);
            if (first != null && first.get() != null) return previous;
            results.submit(() -> reachable.test(other) ? other : null);
            for (int pending = first == null ? 2 : 1; pending > 0; pending--) {
                Future<String> result = results.poll(deadline - System.nanoTime(), TimeUnit.NANOSECONDS);
                if (result == null) break;
                String available = result.get();
                if (available == null) continue;
                if (result == preferred) return previous;
                long until = Math.min(deadline, start + TimeUnit.MILLISECONDS.toNanos(preferMs));
                try {
                    if (preferred.get(Math.max(0, until - System.nanoTime()), TimeUnit.NANOSECONDS) != null)
                        return previous;
                } catch (TimeoutException ignored) {
                    // Only switch after a successful probe of the other trusted address.
                }
                return other;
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
