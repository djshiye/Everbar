// SPDX-License-Identifier: GPL-2.0-or-later
// Opens the settings window of an extension. GNOME shows one such window at a time and ignores everyone who asks for
// another, so the one that is open comes to the front.
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const ALL = 'org.gnome.Shell.Extensions';

/** Whether they are open now, or will be in a moment. */
export function openPreferences(uuid) {
    Main.overview.hide();
    const window = global.get_window_actors().map(actor => actor.meta_window).find(w => w.get_wm_class() === ALL);
    if (!window) {
        Main.extensionManager.openExtensionPrefs(uuid, '', {});
        return true;
    }
    Main.activateWindow(window);
    const nameOf = id => Main.extensionManager.lookup(id)?.metadata.name;
    const isOther = window.title !== nameOf(uuid) && Main.extensionManager.getUuids().some(id => nameOf(id) === window.title);
    if (isOther)
        Main.notify(`The settings of ${window.title} are still open`, 'GNOME shows one settings window at a time. Close this one first.');
    return !isOther;
}
