// SPDX-License-Identifier: GPL-2.0-or-later
// GNOME has one clock, one system menu and one Activities button. On the other screens the bar shows the same once
// more, in its own colours and size; a click opens the one real menu, right there.
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {STANDS, isInLines, textOf} from './standing.js';
import {ownStyle} from './tray.js';

const {SYNC_CREATE} = GObject.BindingFlags;
// The arrow key that points from a bar into the screen.
const AWAY = {TOP: Clutter.KEY_Down, BOTTOM: Clutter.KEY_Up, LEFT: Clutter.KEY_Right, RIGHT: Clutter.KEY_Left};
const ENTER = [Clutter.KEY_space, Clutter.KEY_Return];

// Something as it is drawn on GNOME's bar right now, as large as it is there.
const Picture = GObject.registerClass(class EverbarPicture extends Clutter.Clone {
    _init(source, scope) {
        super._init({source});
        source.connectObject('notify::size', scope.beforeRedraw(() => this.source && this.queue_relayout()), this);
    }

    vfunc_get_preferred_width() {
        return [0, this.source?.width ?? 0];
    }

    vfunc_get_preferred_height() {
        return [0, this.source?.height ?? 0];
    }
});

/** What GNOME's buttons show, and what other extensions add to it, once more: the same boxes, icons and texts. */
class Copies {
    constructor(scope) {
        this._scope = scope;
        this._copies = new Map();       // GNOME's -> ours
        this._rooms = new Map();        // an empty widget of ours -> what it is as large as
        this._inWords = null;
    }

    /** The copy of `part`, if there is one. */
    of(part) {
        return this._copies.get(part) ?? null;
    }

    make(part) {
        const copy = this._copy(part);
        this._fillRooms();
        return copy;
    }

    /** This label is shown in words from now on, whatever they look like on GNOME's bar. null: none is. */
    setInWords(label) {
        const before = this._inWords;
        this._inWords = label;
        [before, label].forEach(l => l && this._renew(l));
    }

    // Words in sizes and colours of their own can only be shown as a picture. Lines of ours may be smaller, too.
    _isPainted(label) {
        return label.clutter_text.use_markup && !isInLines(label) && label !== this._inWords;
    }

    _renew(label) {
        const copy = this.of(label);
        if (!copy || this._isPainted(label) === copy instanceof Picture)
            return;
        const box = copy.get_parent();
        copy.destroy();
        this._add(label, box);
    }

    _copy(part) {
        const copy = part instanceof St.BoxLayout ? this._box(part)
            : part instanceof St.Icon ? this._icon(part)
                : part instanceof St.Label && !this._isPainted(part) ? this._label(part)
                    : this._room(part) ?? new Picture(part, this._scope);
        copy.y_align = part.y_align;
        if (!part.has_style_class_name?.(STANDS[1]))
            copy.x_align = part.x_align;
        for (const name of ['x_expand', 'y_expand']) {
            if (part[name])
                copy[name] = true;
        }
        for (const name of ['visible', 'opacity'])
            part.bind_property(name, copy, name, SYNC_CREATE);
        this._copies.set(part, copy);
        copy.connect('destroy', () => this._copies.delete(part));
        return copy;
    }

    // A look that another extension gave it. Ours (tray.js) comes on top, on each bar by itself.
    _dress(part, copy) {
        let own = null;
        const dress = () => {
            if (own !== ownStyle(part))
                copy.set_style(own = ownStyle(part));
        };
        part.connectObject('notify::style', dress, copy);
        dress();
        return copy;
    }

    _icon(part) {
        const copy = new St.Icon();
        for (const name of ['style-class', 'icon-size', 'gicon', 'fallback-gicon'])
            part.bind_property(name, copy, name, SYNC_CREATE);
        this._passWheelOn(part, copy);
        return this._dress(part, copy);
    }

    _label(part) {
        const copy = new St.Label(), {clutter_text: text} = part, {x_align, y_align, ellipsize} = text;
        copy.clutter_text.set({x_align, y_align, ellipsize});
        part.bind_property('style-class', copy, 'style-class', SYNC_CREATE);
        const read = () => {
            if (textOf(copy) !== textOf(part))
                copy.text = textOf(part);
        };
        // The text itself too, as not everybody writes it through the label. It gets lost before the label does.
        text.connectObject('notify::text', read, copy);
        part.connectObject('notify::text', read, 'destroy', () => text.disconnectObject(copy), copy);
        read();
        return this._dress(part, copy);
    }

    _box(part) {
        const stands = part.has_style_class_name(STANDS[0]);
        const box = new St.BoxLayout({
            style_class: part.style_class, orientation: stands ? Clutter.Orientation.HORIZONTAL : part.orientation,
        });
        STANDS.forEach(name => box.remove_style_class_name(name));
        part.get_children().forEach(child => this._add(child, box));
        part.connectObject('child-added', (_p, child) => {
            this._add(child, box);
            this._fillRooms();
        }, 'child-removed', (_p, child) => {
            child.disconnectObject(box);
            this.of(child)?.destroy();
        }, box);
        return this._dress(part, box);
    }

    _add(child, box) {
        // GNOME has an icon for everything that could be, and shows few of them: the others can wait.
        if (!child.visible) {
            child.connectObject('notify::visible', () => {
                child.disconnectObject(box);
                this._add(child, box);
                this._fillRooms();
            }, box);
            return;
        }
        const copy = this._copy(child);
        let before = child.get_previous_sibling();
        while (before && !this.of(before))
            before = before.get_previous_sibling();
        if (before)
            box.insert_child_above(copy, this.of(before));
        else
            box.insert_child_below(copy, null);
        if (child instanceof St.Label)
            child.clutter_text.connectObject('notify::use-markup', () => this._renew(child), copy);
    }

    /** An empty widget as large as another one: GNOME's clock has as much room in front as its dot takes behind it. */
    _room(part) {
        const {source} = part.get_constraints().find(c => c instanceof Clutter.BindConstraint) ?? {};
        if (!source || part.get_n_children())
            return null;
        const room = new St.Widget();
        this._rooms.set(room, source);
        room.connect('destroy', () => this._rooms.delete(room));
        return room;
    }

    // Each one as soon as there is a copy of what it is as large as.
    _fillRooms() {
        for (const [room, of] of this._rooms) {
            const source = this.of(of);
            if (!source)
                continue;
            this._rooms.delete(room);
            room.add_constraint(new Clutter.BindConstraint({source, coordinate: Clutter.BindCoordinate.SIZE}));
        }
    }

    // The wheel over GNOME's volume icon changes the volume.
    _passWheelOn(part, copy) {
        const wheel = part.get_actions().find(a => a instanceof Clutter.ScrollController);
        if (!wheel)
            return;
        const own = new Clutter.ScrollController({flags: wheel.flags});
        own.connect('scroll', (_c, ...args) => wheel.emit('scroll', ...args));
        copy.reactive = true;
        copy.add_action(own);
    }
}

export const MirrorButton = GObject.registerClass(class EverbarMirror extends PanelMenu.Button {
    _init(view, source, element) {
        super._init(0.5, source.accessible_name ?? '', true);
        // GNOME's clock has no name of its own: its text says it.
        this.label_actor = source.label_actor;
        this.view = view;
        this.source = source;
        // Themes know the clock by its class and Activities by its name.
        this.add_style_class_name('everbar-mirror');
        if (element === 'dateMenu')
            this.add_style_class_name('clock-display');
        if (source.name)
            this.name = source.name;
        this._element = element;
        const content = source.get_first_child();
        this._copies = new Copies(view.scope);
        // GNOME's dots for the workspaces know by themselves which one is shown.
        if (content)
            this.add_child(content.constructor.name === 'WorkspaceIndicators' ? new content.constructor() : this._copies.make(content));

        const click = new Clutter.ClickGesture({recognize_on_press: element !== 'activitiesButton'});
        click.connect('recognize', () => this._activate());
        this.add_action(click);
        this.connect('scroll-event', (_a, event) => source.event(event, false));

        if (element === 'activitiesButton') {
            Main.overview.connectObject(
                'showing', () => this.add_style_pseudo_class('checked'),
                'hiding', () => this.remove_style_pseudo_class('checked'), this);
            if (Main.overview.visibleTarget)
                this.add_style_pseudo_class('checked');
            // Like GNOME's own, when the key goes up: until then it could land in the overview's search.
            this._keyController.connect('key-release', () => {
                const [, key] = this._keyController.get_key();
                if (!ENTER.includes(key))
                    return Clutter.EVENT_PROPAGATE;
                this._activate();
                return Clutter.EVENT_STOP;
            });
        }
        // The arrow follows the button the menu was opened from, and GNOME's own one gets it back.
        source.menu?.connectObject?.('open-state-changed', (_m, open) => {
            const here = open && source.menu.sourceActor === this;
            this[here ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('active');
            if (here)
                source.remove_style_pseudo_class('active');     // GNOME lights up its own, whoever opened the menu
            if (!open && source.menu.sourceActor === this)
                source.menu.sourceActor = source;
        }, this);
        this.connect('destroy', () => {
            if (source.menu?.sourceActor === this) {
                source.menu.close({animate: false});
                source.menu.sourceActor = source;
            }
        });
    }

    /** What shows here the same as `part` of GNOME's button. */
    copyOf(part) {
        return this._copies.of(part);
    }

    /** Whether the clock is in words here, which can go on several lines, or as it is painted on GNOME's bar. */
    setInWords(on) {
        this._copies.setInWords(on ? this.source._clockDisplay : null);
    }

    /** The real menu, or null for Activities, which has none. */
    get _realMenu() {
        const {menu} = this.source;
        return menu instanceof PopupMenu.PopupMenu ? menu : null;
    }

    _activate() {
        const menu = this._realMenu;
        if (!menu) {
            this.view.bar.overview.showOn(this.view);
            Main.overview.toggle();
            return;
        }
        if (menu.isOpen) {
            const here = menu.sourceActor === this;
            menu.close();
            if (here)
                return;
        }
        this.claimMenu().open();
    }

    /** The menu will open here from now on, unless it is open somewhere else already. Returns it. */
    claimMenu() {
        const menu = this._realMenu;
        if (menu && !menu.isOpen)
            menu.sourceActor = this;
        return menu;
    }

    // What GNOME's menus do with the keys on their own button: Enter and Space, and the arrow away from the bar, which
    // goes into the menu as well.
    _onMenuKeyPress() {
        const [, key] = this._keyController.get_key();
        const [, pressed, latched] = this._keyController.get_state();
        if (pressed || latched || !this._realMenu)
            return super._onMenuKeyPress();
        if (ENTER.includes(key)) {
            this._activate();
            return Clutter.EVENT_STOP;
        }
        if (key === AWAY[this.view.edge]) {
            if (!this._realMenu.isOpen)
                this._activate();
            this._realMenu.actor.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
            return Clutter.EVENT_STOP;
        }
        return super._onMenuKeyPress();
    }

    /** A key in the menu that was opened here: left and right go on to the button next to this one. */
    goOn(keyController) {
        const [, key] = keyController.get_key();
        const direction = {[Clutter.KEY_Left]: St.DirectionType.LEFT, [Clutter.KEY_Right]: St.DirectionType.RIGHT}[key];
        const focus = global.stage.key_focus;
        const from = this._realMenu.actor.contains(focus) ? this : focus;
        const group = direction === undefined ? null : global.focus_manager.get_group(from);
        if (!group)
            return Clutter.EVENT_PROPAGATE;
        group.navigate_focus(from, direction, false);
        return Clutter.EVENT_STOP;
    }
});

/** The mirror `actor` is, or is in; null for anything else. */
export function mirrorAt(actor) {
    while (actor && !(actor instanceof MirrorButton))
        actor = actor.get_parent();
    return actor;
}
