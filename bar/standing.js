// SPDX-License-Identifier: GPL-2.0-or-later
// A bar at the side of the screen has no room for what GNOME puts beside each other: "Fri 25 Dec 14:05", the status
// icons, a dot for each workspace. There it stands, and the clock is written in as few lines as fit.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Scope} from '../shared/scope.js';
import {clockLayouts} from './clockText.js';

const {VERTICAL} = Clutter.Orientation, {CENTER, FILL} = Clutter.ActorAlign;
const SMALL = 85;
/** What is put on a box that stands. */
export const STANDS = ['everbar-vertical', 'everbar-side-icons'];

// A clock in lines -> {text: what it says, lines, markup: how that is written; no lines yet while we are writing}.
const said = new WeakMap();

export const isInLines = label => said.has(label);

/** What a clock says, also where it is written on several lines. */
export function textOf(label) {
    const note = said.get(label);
    return note && (note.lines === null || note.lines === label.text) ? note.text : label.text;
}

/** Writes `text` on `label` in as few lines as fit on a bar `room` stage pixels wide, or come closest to it. */
function writeClock(label, text, room) {
    // Not through the label: an extension that has words of its own for GNOME's clock would answer with them.
    const {clutter_text: paper} = label;
    const write = (lines, small) => {
        // Not a style class: a new style would ask for the clock to be written again.
        if (small)
            paper.set_markup(`<span size="${SMALL}%">${GLib.markup_escape_text(lines, -1)}</span>`);
        else
            paper.set_text(lines);
        return label.get_preferred_width(-1)[1];
    };
    const layouts = clockLayouts(text).map(lines => lines.join('\n'));
    const last = layouts.pop();
    let least = Infinity, closest = null;
    // Rather a little smaller than a time without its colon.
    for (const way of [...layouts.map(l => [l, false]), ...layouts.map(l => [l, true]), [last, false]]) {
        const width = write(...way);
        if (width <= room)
            return;
        if (width < least)
            [least, closest] = [width, way];
    }
    write(...closest);
}

const spacingOf = box => (box.get_stage() ? box.get_theme_node().get_length('spacing') : 0);

// One of GNOME's parts of a button; on another screen's bar what shows the same there (mirror.js).
const partOf = (button, name) => button?.source ? button.copyOf(button.source[name]) : button?.[name];

export class Standing {
    constructor(view) {
        this._view = view;
        this.scope = new Scope();
        this._boxes = new Map();        // box -> {orientation, spacing} from before
        const {activities, dateMenu, quickSettings} = view.panel.statusArea;
        this._dateMenu = dateMenu;
        const dots = activities?.get_first_child(), icons = partOf(quickSettings, '_indicators');
        if (dots instanceof St.BoxLayout)
            this._standDots(dots);
        if (icons)
            this._standIcons(icons);
        const clock = dateMenu?.get_first_child();
        if (clock instanceof St.BoxLayout)
            this._stand(clock);
        // On another screen, words in colours of their own are a picture. That can't go on several lines. At the end it
        // is one again, but not before _standClock() has let go of the words.
        this.scope.add(() => dateMenu?.setInWords?.(false));
        dateMenu?.setInWords?.(true);
        this._findClock();
    }

    _standDots(dots) {
        const center = dot => (dot.x_align = CENTER);
        this._stand(dots);
        dots.add_style_class_name('everbar-side-icons');
        dots.get_children().forEach(center);
        this.scope.connect(dots, 'child-added', (_d, dot) => center(dot));
        this.scope.add(() => {
            dots.remove_style_class_name('everbar-side-icons');
            dots.get_children().forEach(dot => (dot.x_align = FILL));
        });
    }

    _standIcons(icons) {
        const {x_align: align} = icons;
        icons.add_style_class_name('everbar-side-icons');
        // Below each other, or beside each other where the bar is wide enough.
        this._turn = () => {
            const stands = !this._rowFits(icons);
            if (stands === this._boxes.has(icons))
                return;
            if (stands)
                this._stand(icons);
            else
                this._lie(icons);
            icons.x_align = stands ? align : CENTER;
        };
        this.scope.connect(icons, 'queue-relayout', this.scope.beforeRedraw(() => this._turn?.()),
            'destroy', () => (this._turn = null));
        this.scope.add(() => {
            if (!this._turn)
                return;
            icons.x_align = align;
            icons.remove_style_class_name('everbar-side-icons');
        });
        icons.x_align = CENTER;
        this._turn();
    }

    /** Whether icons fit beside each other on the bar, however they stand now. */
    _rowFits(icons) {
        const width = actor => {
            if (!actor.visible)
                return 0;
            if (!(actor instanceof St.BoxLayout))
                return actor.get_preferred_width(-1)[1];
            const parts = actor.get_children().map(width).filter(Boolean);
            const {spacing} = this._boxes.get(actor) ?? {spacing: spacingOf(actor)};
            return parts.reduce((sum, w) => sum + w, 0) + Math.max(0, parts.length - 1) * spacing;
        };
        return Boolean(icons.get_stage()) && width(icons) <= this._view.clockRoom;
    }

    // Another extension may take GNOME's clock out of its box, or put it into one of its own: the one that shows the
    // same on another screen is a new one then.
    _findClock() {
        const clock = partOf(this._dateMenu, '_clockDisplay');
        if (clock instanceof St.Label && clock !== this._clock)
            this._standClock(clock);
    }

    _standClock(clock) {
        const {clutter_text: paper, x_align: align} = clock;
        let known = null;
        this._clock = clock;
        this._write = () => {
            if (!clock.get_stage())
                return;
            const text = textOf(clock), room = this._view.clockRoom, key = `${text}/${room}`, before = said.get(clock);
            if (key === known && clock.text === before.lines && paper.use_markup === before.markup)
                return;
            known = key;
            const note = {text, lines: null};
            said.set(clock, note);
            writeClock(clock, text, room);
            Object.assign(note, {lines: clock.text, markup: paper.use_markup});
        };
        // In a moment: others may have a word to say about a new text, and a new font isn't there yet when it is announced.
        const soon = this.scope.beforeRedraw(() => this._write?.());
        clock.x_align = CENTER;
        // GNOME writes through the label; another extension may not.
        this.scope.connect(paper, 'notify::text', () => {
            if (said.get(clock)?.lines !== null)
                soon();
        });
        this.scope.connect(clock, 'notify::mapped', soon, 'style-changed', () => {
            known = null;
            soon();
        }, 'destroy', () => {
            if (this._clock === clock)
                this._clock = this._write = null;
        });
        this.scope.add(() => {
            if (this._clock !== clock)
                return;
            this._clock = this._write = null;
            clock.x_align = align;
            const text = textOf(clock);
            if (!said.delete(clock))
                return;
            // Through the label this time, as GNOME does it: others may have a word to say about it again.
            paper.set_text('');
            clock.text = text;
        });
        this._write();
    }

    _stand(box) {
        if (this._boxes.has(box))
            return;
        this._boxes.set(box, {orientation: box.orientation, spacing: spacingOf(box)});
        box.orientation = VERTICAL;
        box.add_style_class_name('everbar-vertical');
        const standToo = child => {
            if (child instanceof St.BoxLayout)
                this._stand(child);
        };
        box.get_children().forEach(standToo);
        // Also what comes later: another extension's icon, say.
        box.connectObject('child-added', (_b, child) => {
            standToo(child);
            this._findClock();
        }, 'child-removed', (_b, child) => this._lie(child), 'destroy', () => this._boxes.delete(box), this);
    }

    _lie(top) {
        for (const [box, before] of [...this._boxes].filter(([b]) => !top || top.contains(b))) {
            this._boxes.delete(box);
            box.disconnectObject(this);
            box.orientation = before.orientation;
            box.remove_style_class_name('everbar-vertical');
        }
    }

    update() {
        this._turn?.();
        this._write?.();
    }

    destroy() {
        this._lie();
        this.scope.dispose();
    }
}
