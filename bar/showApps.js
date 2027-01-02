// SPDX-License-Identifier: GPL-2.0-or-later
// The button that opens the app grid.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as AppDisplay from 'resource:///org/gnome/shell/ui/appDisplay.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Scope} from '../shared/scope.js';
import {rectOf} from './layout.js';
import {giveMenu, showAppsMenu} from './menus.js';
import {setClass} from './styleClass.js';
import {TILE_KEYS, setMargins, tileCss, tileSize} from './tile.js';

export const ShowApps = GObject.registerClass(class EverbarShowApps extends St.Button {
    _init(view) {
        super._init({
            name: 'everbarShowApps', style_class: 'everbar-task everbar-show-apps', accessible_name: _('Show Apps'),
            can_focus: true, track_hover: true, reactive: true, y_expand: true,
        });
        this.view = view;
        this.scope = new Scope();
        this.focused = this._open;
        // Put together as in task.js: only the ground behind the icon changes its colour.
        this._container = new Clutter.Actor({layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true});
        this._tile = new St.Widget({style_class: 'everbar-tile', x_expand: true, y_expand: true});
        this._icon = new St.Icon({
            style_class: 'everbar-show-apps-icon', x_expand: true, y_expand: true,
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
        });
        this._container.add_child(this._tile);
        this._container.add_child(this._icon);
        this.set_child(this._container);
        this.connect('clicked', () => this._toggle());
        giveMenu(this, () => showAppsMenu(view, this));
        this._delegate = this;
        this.connect('notify::hover', () => view.bar.previews.hoverTooltip(this, this.accessible_name));
        this.connect('destroy', () => {
            if (this._over)
                DND.removeDragMonitor(this._over);
            view.bar.previews.hideTooltip(this);
            this.scope.dispose();
        });
        this.scope.connect(Main.overview, 'item-drag-end', () => this._endOver(),
            'item-drag-cancelled', () => this._endOver());
        this.scope.connect(Main.overview.dash.showAppsButton, 'notify::checked', () => this._updateOn());
        this.scope.connect(Main.overview, 'hidden', () => this._updateOn());
        view.options.watch(this.scope, ['show-apps-icon-file', 'show-apps-icon-side-padding', 'appicon-padding'],
            () => this.configure());
        view.options.watch(this.scope, TILE_KEYS, this.scope.beforeRedraw(() => this.restyle()));
    }

    get _open() {
        return Main.overview.visible && Main.overview.dash.showAppsButton.checked;
    }

    // In use while the app grid is open.
    _updateOn() {
        this.focused = this._open;
        this.restyle();
    }

    /** What a person chose for the apps' highlights goes for this one too. */
    restyle() {
        this._state = this._stateNow();
        const {options, taskbar} = this.view;
        // Red instead, as long as an app would be unpinned here.
        const focused = this.focused && !this._over;
        this._tile.set_style(tileCss(options, {
            hover: this.hover && !this._over, keyFocus: this.has_key_focus(), pressed: this.pressed, focused,
            glides: taskbar.glides, iconColor: () => null,
        }) || null);
        setClass(this._tile, 'focused', focused);
    }

    _stateNow() {
        return [this.hover, this.has_key_focus(), this.pressed].join();
    }

    vfunc_style_changed() {
        super.vfunc_style_changed();
        if (this._state !== undefined && this._state !== this._stateNow())
            this.restyle();
    }

    _toggle() {
        this.view.bar.previews.close(true);
        if (this._open && this.view.bar.overview.screen === this.view.screen.index)
            Main.overview.hide();
        else
            this._showGrid();
    }

    _showGrid() {
        this.view.bar.overview.showApps(this.view);
    }

    get iconRect() {
        return rectOf(this._container);
    }

    // ---- a pinned app dropped here is no longer pinned --------------------

    _canUnpin(source) {
        const {apps} = this.view.bar;
        return source instanceof AppDisplay.AppIcon && !this.view.options.get('taskbar-locked') &&
            apps.isFavorite(source.app.get_id()) && apps.canPin(source.app);
    }

    handleDragOver(source) {
        if (!this._canUnpin(source))
            return DND.DragMotionResult.CONTINUE;
        if (!this._over) {
            this._over = {dragMotion: event => {
                if (event.targetActor !== this && !this.contains(event.targetActor))
                    this._endOver();
                return DND.DragMotionResult.CONTINUE;
            }};
            DND.addDragMonitor(this._over);
            this.add_style_class_name('drop');
            this.restyle();
            this.view.bar.previews.showTooltip(this, _('Unpin'));
        }
        return DND.DragMotionResult.MOVE_DROP;
    }

    _endOver() {
        if (!this._over)
            return;
        DND.removeDragMonitor(this._over);
        this._over = null;
        this.remove_style_class_name('drop');
        this.restyle();
        this.view.bar.previews.hideTooltip(this);
    }

    acceptDrop(source) {
        this._endOver();
        if (!this._canUnpin(source))
            return false;
        this.view.bar.apps.unpin(source.app.get_id());
        return true;
    }

    configure() {
        const {options: o, vertical, room, scale} = this.view;
        const path = o.get('show-apps-icon-file').replace(/^file:\/\//, '');
        const file = path ? Gio.File.new_for_path(path) : null;
        // A picture that is gone: GNOME's own icon again.
        const own = file?.query_exists(null);
        const {inset, tile, icon} = tileSize(room, o.get('appicon-padding'));
        this._icon.gicon = own ? new Gio.FileIcon({file}) : new Gio.ThemedIcon({name: 'view-app-grid-symbolic'});
        this._icon.icon_size = own ? icon : Math.round(room / 2);
        const side = o.get('show-apps-icon-side-padding') / 2;
        setMargins(this._container, vertical ? inset : side, vertical ? side : inset, scale);
        // In the column of the apps' icons, where the bar is wide enough for titles.
        this._container.x_align = vertical && this.view.thickness > this.view.size ? Clutter.ActorAlign.START : Clutter.ActorAlign.CENTER;
        this._container.set_size(tile * scale, tile * scale);
        this.restyle();
    }
});
