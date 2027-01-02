// SPDX-License-Identifier: GPL-2.0-or-later
// The values that can differ from screen to screen. "All screens" writes every screen's entry
// and, where there is one, the key screens without an entry fall back on.
import * as Model from '../shared/model.js';

const VALUES = {
    edge: {
        key: 'panel-positions', fallbackKey: 'panel-position', valid: Model.isEdge,
        setFallback: (s, v) => s.set_string('panel-position', v),
    },
    size: {
        key: 'panel-sizes', fallbackKey: 'panel-size', valid: Model.isSize,
        setFallback: (s, v) => s.set_int('panel-size', v),
    },
    length: {key: 'panel-lengths', valid: Model.isLength, def: 100},
    anchor: {key: 'panel-anchors', valid: Model.isAnchor, def: 'MIDDLE'},
    elements: {key: 'panel-element-positions'},
};

export const mainScreen = ctx => Model.primaryScreen(ctx.screens, ctx.settings.get_string('primary-monitor'));

/** The screen whose values are shown: the chosen one, else the main one. */
const shownScreen = ctx => ctx.scope ?? mainScreen(ctx);

/** Whether every screen has the main one's things on its bar. */
export const sameLayout = ctx => ctx.settings.get_boolean('panel-element-positions-monitors-sync');

function readFor(ctx, what, screen, read = key => ctx.settings.get_value(key)) {
    const v = VALUES[what];
    const text = read(v.key).unpack();
    if (what === 'elements')
        return Model.readElements(text, screen, {everywhere: sameLayout(ctx), main: mainScreen(ctx)});
    return Model.readScreen(text, screen, v.fallbackKey ? read(v.fallbackKey).unpack() : v.def, v.valid);
}

/** What it is until someone changes it. The system can have defaults of its own for these, as Elite does. */
function defaultFor(ctx, what, screen) {
    return readFor(ctx, what, screen, key => ctx.settings.get_default_value(key));
}

export function readValue(ctx, what, screen = shownScreen(ctx)) {
    return readFor(ctx, what, screen);
}

export function writeValue(ctx, what, value, screen = ctx.scope) {
    const v = VALUES[what];
    ctx.settings.set_string(v.key,
        Model.writeScreen(ctx.settings.get_string(v.key), ctx.screens, screen, value));
    if (!screen)
        v.setFallback?.(ctx.settings, value);
}

export function resetValue(ctx, what, screen = ctx.scope) {
    const v = VALUES[what];
    if (screen) {
        writeValue(ctx, what, defaultFor(ctx, what, screen), screen);
        return;
    }
    ctx.settings.reset(v.key);
    if (v.fallbackKey)
        ctx.settings.reset(v.fallbackKey);
}

export function valueChanged(ctx, what, screen = ctx.scope) {
    const screens = screen ? [screen] : ctx.screens.length ? ctx.screens : [undefined];
    return screens.some(s => !Model.same(readFor(ctx, what, s), defaultFor(ctx, what, s)));
}

/** Whether a screen has something other than the first one. */
export const differ = (ctx, whats = Object.keys(VALUES)) => whats.some(what => ctx.screens.some(s =>
    !Model.same(readFor(ctx, what, s), readFor(ctx, what, ctx.screens[0]))));

/** True when "All screens" is chosen but the screens don't agree. */
export const screensDiffer = (ctx, whats) => !ctx.scope && differ(ctx, whats);
