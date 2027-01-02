// SPDX-License-Identifier: GPL-2.0-or-later
// The tile behind an app's icon and behind Show Apps: its size, and what a person chose for its highlight. Everything
// else about it is the stylesheet's, so a theme can change it. No GNOME imports.
import * as Color from './color.js';

/**
 * On a bar whose things have `room` px between its edges: how far the tile stays away from them, how large it is, and
 * the icon on it. The whole height of the bar takes clicks.
 */
export function tileSize(room, iconPadding) {
    const inset = room >= 40 ? 3 : room >= 28 ? 2 : 1;
    return {inset, tile: room - 2 * inset, icon: Math.max(12, room - 2 * iconPadding)};
}

/** What tileCss() reads. */
export const TILE_KEYS = [
    'highlight-appicon-hover', 'highlight-appicon-hover-background-color', 'highlight-appicon-pressed-background-color',
    'highlight-appicon-hover-border-radius', 'highlight-roundness-apps', 'focus-highlight', 'focus-highlight-dominant',
    'focus-highlight-color', 'focus-highlight-opacity',
];

/**
 * The CSS for a tile, '' where nobody chose anything. o: the bar's options.
 * state: {hover, keyFocus (the keyboard is on it), pressed, focused (in use), glides (another extension draws the
 *         highlight under the pointer), iconColor() (the main colour of its icon, or null)}
 */
export function tileCss(o, {hover, keyFocus, pressed, focused, glides, iconColor}) {
    const css = [];
    const lightsUp = o.get('highlight-appicon-hover');
    // Corners chosen on the Look page are the stylesheet's.
    if (o.get('highlight-roundness-apps') < 0 && o.isChosen('highlight-appicon-hover-border-radius'))
        css.push(`border-radius: ${o.get('highlight-appicon-hover-border-radius')}px`);
    let color = '';
    if (lightsUp && !glides) {
        if (pressed && o.isChosen('highlight-appicon-pressed-background-color'))
            color = Color.safe(o.get('highlight-appicon-pressed-background-color'));
        else if ((hover || keyFocus) && !pressed && o.isChosen('highlight-appicon-hover-background-color'))
            color = Color.safe(o.get('highlight-appicon-hover-background-color'));
    }
    // The light of the app in use gives way to the one under the pointer, if there is one.
    const isLit = keyFocus || hover && (lightsUp || glides);
    if (!color && focused && !isLit && o.get('focus-highlight')) {
        const chosen = o.isChosen('focus-highlight-color') || o.isChosen('focus-highlight-opacity');
        const base = o.get('focus-highlight-dominant') ? iconColor() : chosen ? Color.parse(o.get('focus-highlight-color')) : null;
        if (base)
            color = Color.css(Color.withAlpha(base, o.get('focus-highlight-opacity') / 100));
    }
    if (color)
        css.push(`background-color: ${color}`);
    return css.join('; ');
}

/** Margins in the settings' px, in whole pixels of the screen: `side` left and right, `end` above and below. */
export function setMargins(actor, side, end, scale) {
    side = Math.round(side * scale);
    end = Math.round(end * scale);
    actor.set({margin_left: side, margin_right: side, margin_top: end, margin_bottom: end});
}
