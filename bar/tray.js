// SPDX-License-Identifier: GPL-2.0-or-later
// The size and spacing of GNOME's own icons on the bar, for people who set them. Nothing is touched
// while the settings are at "as the theme has it".
import St from 'gi://St';

import {Scope} from '../shared/scope.js';

const KEYS = ['tray-size', 'leftbox-size', 'tray-padding', 'leftbox-padding', 'status-icon-padding'];

const dressed = new WeakMap();      // actor -> {own: its style without ours, full: with ours, css: ours}

/** The style that an actor has from somebody else. */
export const ownStyle = actor => dressed.has(actor) ? dressed.get(actor).own : actor.get_style();

export class TrayStyle {
    constructor(view) {
        this.view = view;
        this.scope = new Scope();
        this._styled = new Set();
        this._watched = new Set();
        this._queue = this.scope.beforeRedraw(() => this._apply());
        view.options.watch(this.scope, KEYS, () => this.update());
    }

    _wanted() {
        const o = this.view.options;
        return o.get('tray-size') > 0 || o.get('leftbox-size') > 0 || o.get('tray-padding') >= 0 ||
            o.get('leftbox-padding') >= 0 || o.get('status-icon-padding') >= 0;
    }

    update() {
        this._restore();
        if (this._wanted())
            this._queue();
    }

    _apply() {
        const {panel, options, vertical, items} = this.view;
        const status = options.get('status-icon-padding');
        const byId = id => items.filter(i => i.id === id).map(i => i.actor);
        this._style(panel._leftBox, options.get('leftbox-size'), options.get('leftbox-padding'), -1, vertical);
        for (const box of [panel._centerBox, panel._rightBox, ...byId('dateMenu'), ...byId('systemMenu')])
            this._style(box, options.get('tray-size'), options.get('tray-padding'), status, vertical);
    }

    _style(actor, size, padding, status, vertical) {
        let css = '';
        if (actor instanceof St.Icon) {
            if (size > 0)
                css += `icon-size: ${size}px;`;
            if (status >= 0 && actor.has_style_class_name('system-status-icon'))
                css += `padding: ${vertical ? `${status}px 0` : `0 ${status}px`};`;
        } else if (actor instanceof St.Label && size > 0) {
            css += `font-size: ${size}px;`;
        } else if (padding >= 0 && actor instanceof St.Widget && actor.has_style_class_name('panel-button')) {
            css += `-natural-hpadding: ${padding}px; -minimum-hpadding: ${Math.min(padding, 6)}px;`;
        }
        if (css)
            this._set(actor, css);
        this._watch(actor);
        for (const child of actor.get_children())
            this._style(child, size, padding, status, vertical);
    }

    // What comes later gets the same: another extension's button, or its icon in GNOME's system menu.
    _watch(actor) {
        if (this._watched.has(actor) || actor instanceof St.Icon || actor instanceof St.Label)
            return;
        this._watched.add(actor);
        this.scope.connect(actor, 'child-added', () => this._queue(), 'destroy', () => this._watched.delete(actor));
    }

    _set(actor, css) {
        if (!this._styled.has(actor)) {
            this._styled.add(actor);
            dressed.set(actor, {own: actor.get_style()});
            this.scope.connect(actor, 'destroy', () => this._styled.delete(actor), 'notify::style', () => {
                const ours = dressed.get(actor);
                if (actor.get_style() === ours.full)
                    return;
                ours.own = actor.get_style();       // somebody else's new one
                this._set(actor, ours.css);
            });
        }
        const ours = dressed.get(actor);
        ours.css = css;
        ours.full = ours.own ? `${ours.own}; ${css}` : css;
        actor.set_style(ours.full);
    }

    _restore() {
        for (const actor of [...this._styled, ...this._watched])
            this.scope.release(actor);
        for (const actor of this._styled) {
            const {own} = dressed.get(actor);
            dressed.delete(actor);
            actor.set_style(own);
        }
        this._styled.clear();
        this._watched.clear();
    }

    destroy() {
        this._restore();
        this.scope.dispose();
    }
}
