// SPDX-License-Identifier: GPL-2.0-or-later
// "When and how it hides": everything about hiding the bar.
import Adw from 'gi://Adw';

import {shortcutRow} from './shortcutRow.js';
import {
    bindReset, choiceRow, comboRow, group, page, sensitiveWhen, spinRow, subpage, switchRow, visibleWithScreens,
} from './rows.js';

export const PROXIMITY = [
    ['FOCUSED_WINDOWS', 'The window in use'],
    ['MAXIMIZED_WINDOWS', 'Maximised windows'],
    ['ALL_WINDOWS', 'Any window'],
];

const FOR_WINDOWS = 'intellihide-hide-from-windows';
const FOR_SCREEN = 'intellihide-hide-from-monitor-windows';

/** One choice, stored in two switches; the one about the whole screen wins. */
function whenRow(ctx) {
    const {settings} = ctx;
    const {row, set} = choiceRow({title: 'Hide the bar', subtitle: '“Always” means until you call for it'}, value => {
        settings.set_boolean(FOR_WINDOWS, value === FOR_WINDOWS);
        settings.set_boolean(FOR_SCREEN, value === FOR_SCREEN);
    });
    ctx.watch([FOR_WINDOWS, FOR_SCREEN], () => set([FOR_SCREEN, FOR_WINDOWS].find(key => settings.get_boolean(key)) ?? '', [
        ['', 'Always'],
        [FOR_WINDOWS, 'When a window needs the space'],
        [FOR_SCREEN, 'When a window is on the same screen'],
    ]));
    bindReset(ctx, row, [FOR_WINDOWS, FOR_SCREEN], row.title);
    return row;
}

export function hidingPage(ctx) {
    const result = page('When and how it hides', 'view-reveal-symbolic', 'hiding');
    const when = (widget, key) => sensitiveWhen(ctx, widget, [key], s => s.get_boolean(key));

    const windows = group(result, 'When it hides');
    windows.add(whenRow(ctx));
    windows.add(sensitiveWhen(ctx, comboRow(ctx, 'intellihide-behaviour', 'Which windows count', PROXIMITY),
        [FOR_WINDOWS, FOR_SCREEN], s => s.get_boolean(FOR_WINDOWS) || s.get_boolean(FOR_SCREEN)));
    windows.add(visibleWithScreens(ctx, switchRow(ctx, 'intellihide-only-secondary', 'Only on your other screens',
        'The bar on the main screen always stays'), 'intellihide-only-secondary'));
    windows.add(switchRow(ctx, 'intellihide-show-in-fullscreen', 'Let it show over full-screen windows'));
    windows.add(switchRow(ctx, 'intellihide-show-on-notification', 'Show it when an app has news'));

    const back = group(result, 'Bringing it back');
    const both = (widget, key) => sensitiveWhen(ctx, widget, ['intellihide-use-pointer', key],
        s => s.get_boolean('intellihide-use-pointer') && s.get_boolean(key));
    back.add(switchRow(ctx, 'intellihide-use-pointer', 'Touch the screen edge with the pointer'));
    back.add(when(switchRow(ctx, 'intellihide-use-pointer-limit-size', 'Only the stretch of edge next to the bar'),
        'intellihide-use-pointer'));
    back.add(when(switchRow(ctx, 'intellihide-use-pressure', 'Push against the edge',
        'A light touch is not enough'), 'intellihide-use-pointer'));
    back.add(both(spinRow(ctx, 'intellihide-pressure-threshold', 'How hard to push',
        {subtitle: 'In pixels of movement', step: 10}), 'intellihide-use-pressure'));
    back.add(both(spinRow(ctx, 'intellihide-pressure-time', 'Time to push that far',
        {subtitle: 'In milliseconds', step: 100}), 'intellihide-use-pressure'));
    back.add(when(switchRow(ctx, 'intellihide-revealed-hover', 'Stay while the pointer is on it'),
        'intellihide-use-pointer'));
    back.add(both(switchRow(ctx, 'intellihide-revealed-hover-limit-size', 'Only along the bar’s own length'),
        'intellihide-revealed-hover'));

    const shortcut = group(result, 'Keyboard');
    shortcut.add(shortcutRow(ctx, 'intellihide-key-toggle', 'Show the bar and keep it'));
    // Stored as -1 (forget) or 0 / 1 (remember, and which way the bar was left).
    const remember = new Adw.SwitchRow({
        title: 'Remember it after a restart', subtitle: 'If you kept the bar with the shortcut, it stays kept',
    });
    ctx.watch(['intellihide-persisted-state'], () => {
        remember.active = ctx.settings.get_int('intellihide-persisted-state') > -1;
    });
    bindReset(ctx, remember, ['intellihide-persisted-state'], remember.title);
    remember.connect('notify::active', () => {
        if (remember.active !== ctx.settings.get_int('intellihide-persisted-state') > -1)
            ctx.settings.set_int('intellihide-persisted-state', remember.active ? 0 : -1);
    });
    shortcut.add(remember);

    const timing = group(result, 'Timing', 'In milliseconds. 1000 is one second.');
    timing.add(when(spinRow(ctx, 'intellihide-reveal-delay', 'Wait before showing', {step: 50}), 'intellihide-use-pointer'));
    timing.add(spinRow(ctx, 'intellihide-close-delay', 'Wait before hiding', {step: 50}));
    timing.add(spinRow(ctx, 'intellihide-animation-time', 'Slide animation', {step: 50}));
    timing.add(spinRow(ctx, 'intellihide-enable-start-delay', 'Wait after you log in', {step: 500}));

    return subpage('When and how it hides', result);
}
