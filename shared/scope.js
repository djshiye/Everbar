// SPDX-License-Identifier: GPL-2.0-or-later
// A Scope owns signals, timers and undo steps, and lets go of all of them at once.
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

export class Scope {
    constructor() {
        // Each one is made when it is first needed: there are dozens of scopes, and many use one of these or none.
        this._objects = this._sources = this._laters = this._undo = null;
        this.alive = true;
    }

    /** connect(object, 'signal', cb, 'signal 2', cb2...): let go of with the scope or the object. */
    connect(object, ...args) {
        object.connectObject(...args, this);
        (this._objects ??= new Set()).add(object);
        return this;
    }

    /** The same callback for several keys of a Gio.Settings. */
    settings(settings, keys, callback) {
        this.connect(settings, ...keys.flatMap(k => [`changed::${k}`, () => callback(k)]));
        return this;
    }

    release(object) {
        if (!this._objects?.delete(object))
            return;
        object.disconnectObject(this);
    }

    /** Runs `fn` when the scope ends, last one first. */
    add(fn) {
        (this._undo ??= []).push(fn);
        return this;
    }

    /** Runs `fn` after `ms`; again and again while it returns true. Returns a handle for cancel(). */
    timeout(ms, fn) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(0, ms), () => {
            if (fn() === true)
                return GLib.SOURCE_CONTINUE;
            this._sources?.delete(id);
            return GLib.SOURCE_REMOVE;
        });
        (this._sources ??= new Set()).add(id);
        return id;
    }

    cancel(id) {
        if (id && this._sources?.delete(id))
            GLib.source_remove(id);
        return 0;
    }

    /** Returns a function that runs `fn` once, just before the next frame, however often it is called. */
    beforeRedraw(fn) {
        let id = 0;
        return () => {
            if (id || !this.alive)
                return;
            id = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
                this._laters?.delete(id);
                id = 0;
                if (this.alive)
                    fn();
                return GLib.SOURCE_REMOVE;
            });
            (this._laters ??= new Set()).add(id);
        };
    }

    dispose() {
        if (!this.alive)
            return;
        this.alive = false;
        this._sources?.forEach(id => GLib.source_remove(id));
        this._laters?.forEach(id => global.compositor.get_laters().remove(id));
        this._objects?.forEach(object => object.disconnectObject(this));
        this._objects = this._sources = this._laters = null;
        const undo = this._undo?.reverse() ?? [];
        this._undo = null;
        for (const fn of undo) {
            try {
                fn();
            } catch (e) {
                console.error(`Everbar: ${e}\n${e?.stack ?? ''}`);
            }
        }
    }
}
