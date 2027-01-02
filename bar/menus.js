// SPDX-License-Identifier: GPL-2.0-or-later
// The menus: right-click on an app, on the bar, and on the Show Apps button.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {AppMenu} from 'resource:///org/gnome/shell/ui/appMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';
import {ngettext} from 'resource:///org/gnome/shell/extensions/extension.js';

import {parseMenuEntries} from '../shared/model.js';
import {gnomeSettings} from '../shared/settings.js';
import {closeWindows} from './actions.js';

const SIDES = {TOP: St.Side.TOP, BOTTOM: St.Side.BOTTOM, LEFT: St.Side.LEFT, RIGHT: St.Side.RIGHT};

/** "Quit" for the windows a button stands for, and for all of its app's where there are more of them. */
class QuitItems {
    constructor(menu, button) {
        this._button = button;
        this.own = menu.addAction('', () => closeWindows(button.windows));
        this._all = menu.addAction('', () => closeWindows(this._everywhere));
    }

    /** On every screen and workspace, also where the bar shows only the windows that are here. */
    get _everywhere() {
        return this._button.app.get_windows().filter(w => !w.skip_taskbar);
    }

    update() {
        const own = this._button.windows.length, all = this._everywhere.length;
        const text = n => (n > 1 ? ngettext('Quit %d Window', 'Quit %d Windows', n).format(n) : _('Quit'));
        this.own.visible = own > 0;
        this.own.label.text = text(own);
        this._all.visible = all > own;
        this._all.label.text = text(all);
    }
}

/** GNOME's app menu, with "Quit" for just the windows this button stands for. */
class AppItemsMenu extends AppMenu {
    constructor(button, side) {
        super(button, side, {favoritesSection: true, showSingleWindows: true});
        this._button = button;
        this.setApp(button.app);
        this._quitItem.destroy();
        this._quit = new QuitItems(this, button);
        // GNOME updates "its" quit item when the app starts or stops.
        this._quitItem = this._quit.own;
    }

    _updateQuitItem() {
        this._quit?.update();
    }

    _updateDetailsVisibility() {
        super._updateDetailsVisibility();
        if (this._button && !this._button.options.get('secondarymenu-contains-showdetails'))
            this._detailsItem.visible = false;
    }

    open(params) {
        this._updateQuitItem();
        this._updateDetailsVisibility();
        return super.open(params);
    }
}

/** The short menu, for people who want no more than "Quit". An app without a window here can open one instead. */
class ShortMenu extends PopupMenu.PopupMenu {
    constructor(button, side) {
        super(button, 0.5, side);
        this.actor.add_style_class_name('app-menu');
        this._button = button;
        this._newWindow = this.addAction(_('New Window'),
            () => button.view.bar.actions.launch(button.taskbar.taskOf(button), {here: true}));
        this._quit = new QuitItems(this, button);
    }

    open(params) {
        this._quit.update();
        this._newWindow.visible = !this._button.windows.length && this._button.app.can_open_new_window();
        return super.open(params);
    }
}

export class TaskMenu {
    constructor(button, manager) {
        this._button = button;
        this._manager = manager;
        this._menu = null;
        Main.overview.connectObject('hiding', () => this._menu?.close({animate: false}), button);
    }

    get isOpen() {
        return this._menu?.isOpen ?? false;
    }

    open() {
        const {_button: button} = this;
        const {view} = button;
        const Kind = button.options.get('secondarymenu-contains-appmenu') ? AppItemsMenu : ShortMenu;
        if (!(this._menu instanceof Kind)) {
            this._menu?.destroy();
            this._menu = new Kind(button, SIDES[view.edge]);
            this._menu.actor.hide();
            Main.uiGroup.add_child(this._menu.actor);
            this._manager.addMenu(this._menu);
            this._menu.connect('open-state-changed', (_m, open) => {
                button[open ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('active');
                view.hiding.menuChanged();
                if (!open)
                    button.emit('menu-state-changed', false);
            });
        }
        this._menu.open();
    }

    // What GNOME's AppMenu asks its menu for when it opens it from the keyboard.
    get actor() {
        return this._menu?.actor;
    }

    close(params) {
        this._menu?.close(params);
    }

    destroy() {
        this._menu?.destroy();
        this._menu = null;
    }
}

/** Starts `command` the way a person typed it, without a shell in between. */
function run(command) {
    try {
        const [, argv] = GLib.shell_parse_argv(command);
        Util.spawn(argv);
    } catch (e) {
        Main.notifyError(_('Execution of “%s” failed:').format(command), e.message);
    }
}

const TERMINALS = ['org.gnome.Ptyxis', 'org.gnome.Console', 'org.gnome.Terminal', 'com.mitchellh.ghostty', 'kitty', 'Alacritty'];

function openTerminal(bar) {
    const app = TERMINALS.map(id => bar.apps.lookup(`${id}.desktop`)).find(Boolean);
    const command = gnomeSettings('org.gnome.desktop.default-applications.terminal')?.get_string('exec');
    if (command && GLib.find_program_in_path(command.split(' ')[0]))
        run(command);
    else
        app?.open_new_window(-1);
}

// Where GNOME's own app isn't installed, others that do its job.
const INSTEAD = {
    'gnome-extensions-app': ['com.mattjakeman.ExtensionManager'],
    'gnome-system-monitor': ['io.missioncenter.MissionCenter', 'net.nokyan.Resources'],
};

function addCommand(menu, bar, title, command) {
    if (!title || !command)
        return;
    // What it opens would stay behind the overview.
    const add = start => menu.addAction(title, () => {
        Main.overview.hide();
        start();
    });
    if (command === 'TERMINALSETTINGS') {
        add(() => openTerminal(bar));
        return;
    }
    // Programs that aren't installed don't get an item that does nothing.
    let program = '';
    try {
        [program] = GLib.shell_parse_argv(command)[1];
    } catch {}
    if (program && GLib.find_program_in_path(program)) {
        add(() => run(command));
        return;
    }
    const app = INSTEAD[program]?.map(id => bar.apps.lookup(`${id}.desktop`)).find(Boolean);
    if (app)
        add(() => app.activate());
}

const separator = menu => menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

class OwnMenu {
    constructor(view, source, fill) {
        const {bar} = view;
        this.menu = new PopupMenu.PopupMenu(source, 0.5, SIDES[view.edge]);
        this.menu.actor.add_style_class_name(`panel-menu everbar-menu${view.edge === 'BOTTOM' ? ' everbar-above' : ''}`);
        this.menu.actor.hide();
        Main.uiGroup.add_child(this.menu.actor);
        this._manager = new PopupMenu.PopupMenuManager(view.panel);
        this._manager.addMenu(this.menu);
        fill(this.menu, bar);
        this.menu.connect('open-state-changed', (_m, open) => {
            source[open ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('active');
            view.hiding.menuChanged(open ? this.menu : null);
            if (!open)
                view.bar.scope.timeout(400, () => this.destroy());
        });
        this.view = view;
        view.bar.openMenus.add(this);
    }

    /** byKeyboard: the first item is ready for Enter. */
    open(byKeyboard = false) {
        this.view.bar.previews.close(true);
        this.menu.open();
        if (byKeyboard)
            this.menu.actor.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
    }

    openAt(x, y) {
        const {edge, rect} = this.view;
        // From the bar's edge, not from the middle of it.
        const point = {
            TOP: [x, rect.y + rect.height], BOTTOM: [x, rect.y], LEFT: [rect.x + rect.width, y], RIGHT: [rect.x, y],
        }[edge];
        Main.layoutManager.setDummyCursorGeometry(point[0], point[1], 0, 0);
        this.open();
    }

    destroy() {
        this.view.bar.openMenus.delete(this);
        this.menu?.destroy();
        this.menu = null;
    }
}

/**
 * The two ways to ask for a menu with a hand: the right button, and a finger that stays. `opened(x, y)` opens it;
 * where `isHere(x, y)` is false, whatever else is there gets the click. Returns the two gestures.
 */
export function onMenuWanted(actor, opened, isHere = () => true) {
    return [
        new Clutter.ClickGesture({required_button: Clutter.BUTTON_SECONDARY, recognize_on_press: true}),
        new Clutter.LongPressGesture(),
    ].map(gesture => {
        const at = fn => () => {
            const {x, y} = gesture.get_coords_abs();
            return fn(x, y);
        };
        gesture.connect('may-recognize', at(isHere));
        gesture.connect('recognize', at(opened));
        actor.add_action(gesture);
        return gesture;
    });
}

/** A menu for one of our own buttons. `make` returns an OwnMenu; the Menu key on the keyboard opens it too. */
export function giveMenu(button, make) {
    onMenuWanted(button, () => make().open());
    button.connect('popup-menu', () => make().open(true));
}

/** What the menus of the bar and of Show Apps end with. */
function addSettings(menu, bar) {
    const locked = bar.options.get('taskbar-locked');
    menu.addAction(locked ? _('Unlock Taskbar') : _('Lock Taskbar'),
        () => bar.options.settings.set_boolean('taskbar-locked', !locked));
    separator(menu);
    addCommand(menu, bar, _('Settings'), 'gnome-control-center');
    menu.addAction(_('Everbar Settings'), () => bar.host.openPreferences());
}

const entries = bar => parseMenuEntries(bar.options.get('context-menu-entries'));

/** The bar's own menu, for its empty parts and, with the button as its `source`, for Show Desktop. */
export function barMenu(view, source = Main.layoutManager.dummyCursor) {
    return new OwnMenu(view, source, (menu, bar) => {
        for (const {title, cmd} of entries(bar))
            addCommand(menu, bar, title, cmd);
        separator(menu);
        menu.addAction(bar.actions.desktopShown ? _('Restore Windows') : _('Show Desktop'), () => bar.actions.toggleDesktop());
        addSettings(menu, bar);
    });
}

/** The menu of Show Apps. */
export function showAppsMenu(view, source) {
    return new OwnMenu(view, source, (menu, bar) => {
        addCommand(menu, bar, _('Power'), 'gnome-control-center power');
        addCommand(menu, bar, _('Displays'), 'gnome-control-center display');
        addCommand(menu, bar, _('System'), 'gnome-control-center system');
        addCommand(menu, bar, _('Disks'), 'gnome-disks');
        addCommand(menu, bar, _('Logs'), 'gnome-logs');
        const titles = bar.options.get('show-apps-button-context-menu-titles');
        const commands = bar.options.get('show-apps-button-context-menu-commands');
        separator(menu);
        if (titles.length === commands.length)
            titles.forEach((title, i) => addCommand(menu, bar, title, commands[i]));
        separator(menu);
        for (const {title, cmd} of entries(bar))
            addCommand(menu, bar, title, cmd);
        separator(menu);
        addSettings(menu, bar);
    });
}
