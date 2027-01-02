// SPDX-License-Identifier: GPL-2.0-or-later
// The "Clicks & keys" page: clicks, scrolling, number keys and the bar's menus.
import Adw from 'gi://Adw';

import {commandList} from './commandList.js';
import {parseMenuEntries} from '../shared/model.js';
import {shortcutRow} from './shortcutRow.js';
import {
    bindReset, choiceRow, comboRow, expanderRow, group, page, sensitiveWhen, spinRow, switchRow, visibleWithScreens,
} from './rows.js';
import {addBarNotices} from './waiting.js';

const CLICKS = [
    ['CYCLE-MIN', 'Switch, then minimise'],
    ['CYCLE', 'Switch between windows'],
    ['RAISE', 'Bring to the front'],
    ['MINIMIZE', 'Show or minimise'],
    ['TOGGLE-SHOWPREVIEW', 'Previews or minimise'],
    ['TOGGLE-CYCLE', 'Switch or minimise'],
    ['TOGGLE-SPREAD', 'Spread or minimise'],
    ['LAUNCH', 'Open a new window'],
    ['QUIT', 'Close the app'],
];

const SCROLLS = [
    ['CYCLE_WINDOWS', 'Switch windows'],
    ['SWITCH_WORKSPACE', 'Switch workspace'],
    ['CHANGE_VOLUME', 'Change the volume'],
    ['NOTHING', 'Do nothing'],
];
// On an app this leaves the scrolling to the bar. The bar has nobody to leave it to: there it is "Do nothing".
const PASS = 'PASS_THROUGH';

const TITLES = 'show-apps-button-context-menu-titles';
const COMMANDS = 'show-apps-button-context-menu-commands';

function barScrollRow(ctx) {
    const {settings} = ctx;
    const key = 'scroll-panel-action';
    const {row, set} = choiceRow({title: 'Scrolling on the bar'}, value => settings.set_string(key, value));
    ctx.watch([key], () => {
        const action = settings.get_string(key);
        set(action === PASS ? 'NOTHING' : action, SCROLLS);
    });
    bindReset(ctx, row, [key], row.title);
    return row;
}

export function clicksPage(ctx) {
    const {settings} = ctx;
    const result = page('Clicks & keys', 'input-mouse-symbolic', 'clicks');
    addBarNotices(ctx, result);

    const clicks = group(result, 'Clicking an app');
    clicks.add(comboRow(ctx, 'click-action', 'Click', CLICKS, 'What clicking a running app does'));
    const others = expanderRow('Other clicks', 'Shift and the middle button');
    others.add_row(comboRow(ctx, 'shift-click-action', 'Shift and click', CLICKS));
    others.add_row(comboRow(ctx, 'middle-click-action', 'Middle click', CLICKS));
    others.add_row(comboRow(ctx, 'shift-middle-click-action', 'Shift and middle click', CLICKS));
    clicks.add(others);

    const scrolling = group(result, 'Scrolling');
    const actions = ['scroll-icon-action', 'scroll-panel-action'];
    const isOneOf = (...some) => key => some.includes(settings.get_string(key));
    scrolling.add(comboRow(ctx, 'scroll-icon-action', 'Scrolling on an app', [[PASS, 'Same as on the bar'], ...SCROLLS]));
    scrolling.add(barScrollRow(ctx));
    const fine = expanderRow('Scrolling details');
    for (const [key, action, title] of [
        ['scroll-icon-delay', actions[0], 'Pause between steps on an app'],
        ['scroll-panel-delay', actions[1], 'Pause between steps on the bar'],
    ]) {
        fine.add_row(sensitiveWhen(ctx, spinRow(ctx, key, title, {subtitle: 'In milliseconds', step: 50}),
            [action], () => !isOneOf(PASS, 'NOTHING')(action)));
    }
    fine.add_row(sensitiveWhen(ctx, switchRow(ctx, 'scroll-panel-show-ws-popup', 'Show the workspace pop-up',
        'When scrolling switches workspaces'), actions, () => actions.some(isOneOf('SWITCH_WORKSPACE'))));
    scrolling.add(fine);

    const numbers = group(result, 'Number keys');
    numbers.add(switchRow(ctx, 'hot-keys', 'Open apps with number keys',
        'Super and 1 opens the first app on the bar, Super and 2 the second'));
    const keys = expanderRow('Number key options');
    keys.add_row(comboRow(ctx, 'hotkey-prefix-text', 'Keys to hold', [['Super', 'Super'], ['SuperAlt', 'Super + Alt']]));
    keys.add_row(comboRow(ctx, 'shortcut-num-keys', 'Which number keys',
        [['BOTH', 'Both'], ['NUM_ROW', 'Top row'], ['NUM_KEYPAD', 'Number pad']]));
    keys.add_row(switchRow(ctx, 'shortcut-previews', 'Show previews if an app has several windows'));
    keys.add_row(comboRow(ctx, 'hotkeys-overlay-combo', 'Show the numbers on the icons',
        [['TEMPORARILY', 'For a moment'], ['ALWAYS', 'Always'], ['NEVER', 'Never']]));
    keys.add_row(sensitiveWhen(ctx,
        spinRow(ctx, 'overlay-timeout', 'How long after a number key', {subtitle: 'In milliseconds', step: 50}),
        ['hotkeys-overlay-combo'], s => s.get_string('hotkeys-overlay-combo') === 'TEMPORARILY'));
    keys.add_row(shortcutRow(ctx, 'shortcut', 'Shortcut to show the numbers'));
    keys.add_row(spinRow(ctx, 'shortcut-timeout', 'How long after that shortcut',
        {subtitle: 'In milliseconds', step: 100}));
    // Bars that each have their own windows always show their numbers, if any does. A hidden one still has to come out.
    const haveAnyway = s => s.get_string('hotkeys-overlay-combo') === 'ALWAYS' && s.get_boolean('isolate-monitors') && !s.get_boolean('intellihide');
    keys.add_row(visibleWithScreens(ctx, sensitiveWhen(ctx,
        switchRow(ctx, 'shortcut-overlay-on-secondary', 'Show the numbers on every screen'),
        ['multi-monitors', 'hotkeys-overlay-combo', 'isolate-monitors', 'intellihide'],
        s => s.get_boolean('multi-monitors') && !haveAnyway(s))));
    numbers.add(sensitiveWhen(ctx, keys, ['hot-keys'], s => s.get_boolean('hot-keys')));

    const menus = group(result, 'App menus', 'What you get when you right-click an app.');
    const items = 'secondarymenu-contains-appmenu';
    menus.add(switchRow(ctx, items, 'Include the app’s own menu items', 'Off: just “Quit”, and “New Window” for an app that isn’t open'));
    menus.add(sensitiveWhen(ctx, switchRow(ctx, 'secondarymenu-contains-showdetails', 'Include “App Details”'),
        [items], s => s.get_boolean(items)));

    const own = new Adw.PreferencesGroup({
        title: 'Your items in the bar’s menu', description: 'Right-click an empty part of the bar to see them.',
    });
    result.add(own);
    const entries = () => parseMenuEntries(settings.get_string('context-menu-entries'));
    own.set_header_suffix(commandList(ctx, {
        keys: ['context-menu-entries'],
        title: 'Your items in the bar’s menu',
        add: row => own.add(row),
        remove: row => own.remove(row),
        read: entries,
        write: list => settings.set_string('context-menu-entries', JSON.stringify(list)),
        reset: () => settings.reset('context-menu-entries'),
        byDefault: () => parseMenuEntries(settings.get_default_value('context-menu-entries').unpack()),
    }));

    // Stored as two lists side by side: the names and the commands.
    const apps = new Adw.PreferencesGroup({
        title: 'Your items in the Show Apps button’s menu', description: 'Right-click the button to see them.',
    });
    result.add(apps);
    apps.set_header_suffix(commandList(ctx, {
        keys: [TITLES, COMMANDS],
        title: 'Your items in the Show Apps button’s menu',
        add: row => apps.add(row),
        remove: row => apps.remove(row),
        read: () => {
            const commands = settings.get_strv(COMMANDS);
            return settings.get_strv(TITLES).map((title, i) => ({title, cmd: commands[i] ?? ''}));
        },
        write: list => {
            settings.set_strv(COMMANDS, list.map(e => e.cmd));
            settings.set_strv(TITLES, list.map(e => e.title));
        },
        reset: () => {
            settings.reset(COMMANDS);
            settings.reset(TITLES);
        },
        byDefault: () => [],
    }));
    return result;
}
