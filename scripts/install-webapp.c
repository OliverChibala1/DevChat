// Linux installer for the hosted DevChat web app. Uses GNOME Web's installer
// and the desktop's confirmation dialog. No account credentials are needed.
#include <gio/gdesktopappinfo.h>
#include <libportal/portal.h>
#include "devchat-icon.h"

#define SITE "https://devchat-oliver.vercel.app/"
#define PROVIDER "org.gnome.Epiphany.WebAppProvider"
#define OBJECT "/org/gnome/Epiphany/WebAppProvider"

static GMainLoop *loop;
static GDBusConnection *bus;
static int status;

static void failed(const char *message) {
    status = 1;
    g_printerr("%s\n", message);
    const char *args[] = {"/usr/bin/notify-send", "DevChat installation", message, NULL};
    g_subprocess_newv(args, G_SUBPROCESS_FLAGS_NONE, NULL);
}

static void open_app(XdpPortal *portal, const char *id) {
    g_autoptr(GError) error = NULL;
    if (!xdp_portal_dynamic_launcher_launch(portal, id, NULL, &error))
        failed(error->message);
    else
        g_print("Opened DevChat web app.\n");
}

static void confirmed(GObject *source, GAsyncResult *result, gpointer unused) {
    (void)unused;
    XdpPortal *portal = XDP_PORTAL(source);
    g_autoptr(GError) error = NULL;
    g_autoptr(GVariant) response =
        xdp_portal_dynamic_launcher_prepare_install_finish(portal, result, &error);
    const char *token;
    if (!response) {
        if (!g_error_matches(error, G_IO_ERROR, G_IO_ERROR_CANCELLED))
            failed(error->message);
    } else if (!g_variant_lookup(response, "token", "&s", &token)) {
        failed("The desktop did not confirm installation.");
    } else {
        g_autoptr(GVariant) installed = g_dbus_connection_call_sync(
            bus, PROVIDER, OBJECT, PROVIDER, "Install",
            g_variant_new("(sss)", SITE, "DevChat", token), G_VARIANT_TYPE("(s)"),
            G_DBUS_CALL_FLAGS_NONE, 30000, NULL, &error);
        if (installed) {
            const char *id;
            g_variant_get(installed, "(&s)", &id);
            open_app(portal, id);
        } else {
            failed(error->message);
        }
    }
    g_main_loop_quit(loop);
}

int main(void) {
    g_autoptr(GError) error = NULL;
    bus = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, &error);
    if (!bus) { failed(error->message); return 1; }
    g_autoptr(XdpPortal) portal = xdp_portal_new();
    g_autoptr(GVariant) existing = g_dbus_connection_call_sync(
        bus, PROVIDER, OBJECT, PROVIDER, "GetInstalledApps", NULL,
        G_VARIANT_TYPE("(as)"), G_DBUS_CALL_FLAGS_NONE, 15000, NULL, &error);
    if (!existing) { failed(error->message); return 1; }
    g_auto(GStrv) ids = NULL;
    g_variant_get(existing, "(^as)", &ids);
    for (int i = 0; ids[i]; ++i) {
        g_autoptr(GDesktopAppInfo) app = g_desktop_app_info_new(ids[i]);
        if (app && g_strcmp0(g_app_info_get_name(G_APP_INFO(app)), "DevChat") == 0) {
            const char *cmd = g_app_info_get_commandline(G_APP_INFO(app));
            if (cmd && g_strstr_len(cmd, -1, SITE)) {
                open_app(portal, ids[i]);
                return status;
            }
        }
    }
    g_autoptr(GBytes) png = g_bytes_new_static(devchat_icon, devchat_icon_len);
    g_autoptr(GIcon) icon = g_bytes_icon_new(png);
    g_autoptr(GVariant) serialized = g_icon_serialize(icon);
    loop = g_main_loop_new(NULL, FALSE);
    xdp_portal_dynamic_launcher_prepare_install(portal, NULL, "DevChat",
        serialized, XDP_LAUNCHER_WEBAPP, SITE, FALSE, FALSE, NULL, confirmed, NULL);
    g_main_loop_run(loop);
    g_main_loop_unref(loop);
    g_object_unref(bus);
    return status;
}
