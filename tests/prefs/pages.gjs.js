// SPDX-License-Identifier: GPL-2.0-or-later
// The pages of the settings window: what depends on something else, one choice stored in two settings, and the page
// that a part's own menu asks for.
//
//   gjs -m tests/prefs/pages.gjs.js BUILT_FOLDER
//
// Needs a running Wayland or X session. Keeps its settings in memory.
import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const dir = Gio.File.new_for_path(ARGV[0]);
const load = (folder, name) => import(dir.get_child(folder).get_child(`${name}.js`).get_uri());
const source = Gio.SettingsSchemaSource.new_from_directory(
    dir.get_child('schemas').get_path(), Gio.SettingsSchemaSource.get_default(), false);
const metadata = JSON.parse(new TextDecoder().decode(dir.get_child('metadata.json').load_contents(null)[1]));
const SCHEMA = metadata['settings-schema'];
const {keptSettings} = await load('shared', 'settings');
const backend = Gio.memory_settings_backend_new();
// Kept under their names, so the pages get these too.
const settingsOf = part => keptSettings(SCHEMA + part, () =>
    Gio.Settings.new_full(source.lookup(SCHEMA + part, true), backend, null));
const PARTS = ['desktop-tweaks', 'window-memory', 'extension-menu', 'keep-awake', 'window-snap', 'system-monitor', 'desktop-icons'];
PARTS.forEach(part => settingsOf(`.${part}`));
const settings = settingsOf('');
Adw.init();

let failed = 0;
const same = (what, got, wanted) => {
    const good = JSON.stringify(got) === JSON.stringify(wanted);
    failed += !good;
    print(`${good ? 'ok' : 'FAILED'}  ${what}${good ? '' : `: ${JSON.stringify(got)}, not ${JSON.stringify(wanted)}`}`);
};
function* all(widget) {
    yield widget;
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling())
        yield* all(child);
}
const find = (from, type, test = () => true) => [...all(from)].find(w => w instanceof type && test(w));
const wait = ms => new Promise(done => {
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        done();
        return GLib.SOURCE_REMOVE;
    });
});

const {Context} = await load('prefs', 'context');
const {readValue} = await load('prefs', 'barValues');
const window = new Adw.PreferencesWindow();
const ctx = new Context({getSettings: () => settings, metadata, dir}, window);
const pages = {};
for (const name of ['bar', 'apps', 'look', 'clicks', 'previews', 'desktop', 'more']) {
    pages[name] = (await load('prefs', `${name}Page`))[`${name}Page`](ctx);
    window.add(pages[name]);
}
const row = (page, title) => find(page, Adw.PreferencesRow, w => w.title === title);
const choices = combo => Array.from({length: combo.model.get_n_items()}, (_, i) => combo.model.get_string(i));

// ---- one choice for when the bar hides ---------------------------------------
const hiding = (await load('prefs', 'hidingPage')).hidingPage(ctx);
const [WINDOWS, SCREEN] = ['intellihide-hide-from-windows', 'intellihide-hide-from-monitor-windows'];
const hide = row(hiding, 'Hide the bar'), count = row(hiding, 'Which windows count');
const stored = () => [settings.get_boolean(WINDOWS), settings.get_boolean(SCREEN)];
same('it always hides at first, and no window counts', [hide.selected, count.sensitive], [0, false]);
hide.selected = 1;
same('when a window needs the space', [stored(), count.sensitive], [[true, false], true]);
hide.selected = 2;
same('when one is on the same screen, and which ones count matters there too', [stored(), count.sensitive], [[false, true], true]);
settings.set_boolean(WINDOWS, true);
same('with both on, the one that the bar goes by is shown', hide.selected, 2);
find(hide, Gtk.Button, w => w.tooltip_text?.startsWith('Reset')).emit('clicked');
same('its reset button puts back both', [stored(), hide.selected, count.sensitive], [[false, false], 0, false]);

// ---- scrolling ---------------------------------------------------------------
const onApp = row(pages.clicks, 'Scrolling on an app'), onBar = row(pages.clicks, 'Scrolling on the bar');
const popup = row(pages.clicks, 'Show the workspace pop-up');
const pauses = ['an app', 'the bar'].map(where => row(pages.clicks, `Pause between steps on ${where}`));
const usable = () => [...pauses, popup].map(r => r.sensitive);
same('only an app can do the same as the bar', [onApp, onBar].map(r => choices(r).includes('Same as on the bar')), [true, false]);
settings.set_string('scroll-panel-action', 'PASS_THROUGH');
same('for the bar that is nothing, and stays as it is stored', [onBar.selected_item.string, settings.get_string('scroll-panel-action')],
    ['Do nothing', 'PASS_THROUGH']);
settings.set_string('scroll-icon-action', 'NOTHING');
same('no pauses and no pop-up without scrolling', usable(), [false, false, false]);
settings.set_string('scroll-icon-action', 'SWITCH_WORKSPACE');
same('they are back with it', usable(), [true, false, true]);
settings.set_string('scroll-panel-action', 'CHANGE_VOLUME');
settings.set_string('scroll-icon-action', 'PASS_THROUGH');
same('the same as on the bar has the bar’s pause', usable(), [false, true, false]);

// ---- what depends on another switch --------------------------------------------
const follows = (page, title, from, key, values) => {
    const got = values.map(on => {
        from.set_boolean(key, on);
        return row(page, title).sensitive;
    });
    from.reset(key);
    same(`“${title}” goes with its switch`, got, values);
};
follows(pages.clicks, 'Include “App Details”', settings, 'secondarymenu-contains-appmenu', [false, true]);
follows(pages.previews, 'Title and close button', settings, 'window-preview-show-title', [false, true]);
follows(pages.previews, 'Your own title style', settings, 'window-preview-show-title', [false, true]);
const icons = (await load('prefs', 'iconsPage')).iconsPage(ctx.withSettings(settingsOf('.desktop-icons')));
follows(icons, 'Sort by', settingsOf('.desktop-icons'), 'keep-arranged', [true, false]);
for (const title of ['Stay while the pointer is on it', 'Only along the bar’s own length', 'Wait before showing'])
    follows(hiding, title, settings, 'intellihide-use-pointer', [false, true]);
for (const [page, title] of [[pages.apps, 'Pinned apps on every screen'], [pages.clicks, 'Show the numbers on every screen'], [pages.bar, 'Screen']])
    follows(page, title, settings, 'multi-monitors', [false, true]);
const either = (page, title, set, values) => values.map(value => {
    set(value);
    return row(page, title).sensitive;
});
settings.set_boolean('isolate-monitors', true);
same('“Also when only one screen has a bar” is for when that is so', either(pages.apps, 'Also when only one screen has a bar',
    on => settings.set_boolean('multi-monitors', on), [true, false]), [false, true]);
settings.reset('isolate-monitors');
settings.reset('multi-monitors');
same('how close a window is doesn’t matter for maximised ones', either(pages.look, 'How close',
    mode => settings.set_string('trans-dynamic-behavior', mode), ['MAXIMIZED_WINDOWS', 'ALL_WINDOWS']), [false, true]);
settings.reset('trans-dynamic-behavior');
same('marks in the icon’s colour have no other', either(pages.apps, 'Use your own colours',
    on => settings.set_boolean('dot-color-dominant', on), [true, false]), [false, true]);
settings.reset('dot-color-dominant');

// ---- one screen or several -----------------------------------------------------
const SEVERAL = [[hiding, 'Only on your other screens'], [pages.clicks, 'Show the numbers on every screen'],
    [pages.apps, 'Pinned apps on every screen'], [pages.bar, 'Same layout on every screen']];
const screen = (id, index) => ({id, index, connector: id, primary: index === 0, name: id, width: 1920, height: 1080});
const isThere = ([page, title]) => {
    for (let w = row(page, title); w && w !== page; w = w.get_parent()) {
        if (!w.visible)
            return false;
    }
    return true;
};
for (const [what, screens, wanted] of [
    ['what is for several screens is there with two', [screen('A', 0), screen('B', 1)], true],
    ['and not with one', [screen('A', 0)], false],
]) {
    ctx.screens = screens;
    ctx.screensChanged();
    same(what, SEVERAL.map(isThere), SEVERAL.map(() => wanted));
}
settings.set_boolean('intellihide-only-secondary', true);
same('but what keeps the only bar from hiding is', isThere(SEVERAL[0]), true);
settings.reset('intellihide-only-secondary');
ctx.screens = [screen('A', 0), screen('B', 1)];
ctx.scope = ctx.screens[1];
ctx.screensChanged();
const chooser = () => [row(pages.bar, 'Screen').subtitle, ctx.scope?.id ?? 'all'], edges = find(pages.bar, Adw.ToggleGroup);
const places = () => ctx.screens.map(s => readValue(ctx, 'edge', s));
settings.set_boolean('multi-monitors', false);
same('with a bar on the main screen only, that is the one to set up', chooser(), ['Only the main screen has a bar', 'all']);
edges.active_name = 'TOP';
same('and another one will get the same', places(), ['TOP', 'TOP']);
settings.reset('multi-monitors');
settings.set_string('panel-positions', JSON.stringify({A: 'BOTTOM', B: 'LEFT'}));
same('screens that differ', chooser(), ['Your screens differ. A change here applies to all of them.', 'all']);
settings.set_boolean('multi-monitors', false);
edges.active_name = 'LEFT';
edges.active_name = 'TOP';
same('what the other one had stays, for when it has a bar again', [chooser()[1], places()], ['A', ['TOP', 'LEFT']]);
settings.reset('multi-monitors');
same('then it is for all again', chooser()[1], 'all');
settings.reset('panel-positions');
settings.reset('panel-position');
settings.set_string('hotkeys-overlay-combo', 'ALWAYS');
settings.set_boolean('isolate-monitors', true);
const numbers = () => row(pages.clicks, 'Show the numbers on every screen').sensitive;
const shown = numbers();
settings.set_boolean('intellihide', true);
same('numbers that are always on each bar need no switch, unless one hides', [shown, numbers()], [false, true]);
for (const key of ['hotkeys-overlay-combo', 'isolate-monitors', 'intellihide'])
    settings.reset(key);

// ---- without the bar -----------------------------------------------------------
const notices = () => ['bar', 'apps', 'look', 'clicks', 'previews'].map(name =>
    find(pages[name], Adw.PreferencesGroup, w => w.visible && row(w, 'Everbar’s bar is switched off')) !== undefined);
const every = on => [on, on, on, on, on];
same('no notice while the bar is on', notices(), every(false));
settings.set_strv('parts-off', ['bar', 'keep-awake']);
same('the pages about the bar say that it is off', notices(), every(true));
find(row(pages.look, 'Everbar’s bar is switched off'), Gtk.Button).emit('clicked');
same('and switch on just the bar', [settings.get_strv('parts-off'), notices()], [['keep-awake'], every(false)]);

// ---- while another extension does the bar's job ----------------------------------
const gnomes = () => ['GNOME’s top bar', 'GNOME’s dock'].map(title => row(pages.desktop, title).visible);
settings.set_strv('parts-waiting', []);
const without = gnomes();
settings.set_strv('parts-waiting', ['bar=dash-to-panel@jderose9.github.com']);
same('GNOME’s own bar and dock can be set up only then', [without, gnomes()], [[false, false], [true, true]]);
settings.reset('parts-waiting');

// ---- the extension menu's list ---------------------------------------------------
const menu = settingsOf('.extension-menu');
const extensions = (await load('prefs', 'extensionsPage')).extensionsPage(ctx.withSettings(menu));
const reset = find(extensions, Gtk.Button, w => w.tooltip_text === 'Reset “Extensions in the menu” to default');
menu.set_strv('ignore-list', ['one']);
const before = reset.visible;
menu.set_value('ignore-list', menu.get_default_value('ignore-list'));
same('nothing to reset when the list is as it was at first', [before, reset.visible], [true, false]);

// ---- the page a menu asks for ----------------------------------------------------
const memory = settingsOf('.window-memory');
const ask = async request => {
    window.visible_page_name = 'look';
    memory.set_string('request', request);
    await wait(100);
    const view = find(window, Adw.NavigationView);
    return [window.visible_page_name, view.visible_page.title, view.navigation_stack.get_n_items(), memory.get_string('request')];
};
same('a part’s own page', await ask('page:system-monitor'), ['desktop', 'System monitor', 2, '']);
same('another one', await ask('page:keep-awake'), ['desktop', 'Keep awake', 3, '']);
same('back to one that is open below', await ask('page:system-monitor'), ['desktop', 'System monitor', 2, '']);
same('an app or rule of window memory', await ask('show:one'), ['desktop', 'Window memory', 3, '']);
same('nothing for a part without a page', (await ask('page:bar')).slice(1), ['Window memory', 3, '']);
System.exit(failed ? 1 : 0);
