// SPDX-License-Identifier: GPL-2.0-or-later
// The bar's own rules that need no GNOME: where a dropped app goes, how big previews are, the clock at the side, the
// highlights of apps, and text that can be read.
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {clockLayouts} from '../../bar/clockText.js';
import {needsDarkText, over, parse} from '../../bar/color.js';
import {dropResult, taskList} from '../../bar/items.js';
import {ownerOf} from '../../bar/launcherEntry.js';
import {fitPreview} from '../../bar/previewSize.js';
import {settle} from '../../bar/styleClass.js';
import {fontSize, oneLine} from '../../bar/text.js';
import {tileCss, tileSize} from '../../bar/tile.js';

const keys = ['a', 'b', 'x', 'y'];      // a and b are pinned

test('a dropped app is pinned, moved or unpinned by where it lands', () => {
    assert.deepEqual(dropResult('z', false, keys, 2, 1), {pin: 1});
    assert.deepEqual(dropResult('z', true, keys, 2, 2), {pin: 2}, 'the last pinned place is still pinned');
    assert.deepEqual(dropResult('z', true, keys, 2, 3), {order: ['x', 'z', 'y'], unpin: true});
    assert.deepEqual(dropResult('z', false, keys, 2, 2), {order: ['z', 'x', 'y']});
});

test('an app that can’t be pinned only moves', () => {
    assert.deepEqual(dropResult('z', false, keys, 2, 0, false), {order: ['z', 'x', 'y']});
});

test('a window of a pinned app with its own launcher is not a pinned button', () => {
    const list = taskList(['a'], [{id: 'a', windows: [1]}], {showRunning: true, group: false, launchers: true});
    assert.deepEqual(list.map(i => [i.key, i.pinned]), [['a!', true], ['a#1', false]]);
});

test('the preview size is the height, and the width with the bar at the side', () => {
    const o = {size: 180, ratio: [16, 9], fixedX: false, fixedY: false};
    const wide = fitPreview({width: 1920, height: 1080}, {...o, vertical: false});
    assert.deepEqual([wide.width, wide.height], [320, 180]);
    const side = fitPreview({width: 1920, height: 1080}, {...o, vertical: true});
    assert.deepEqual([side.width, side.height], [180, 101]);
    const small = fitPreview({width: 100, height: 50}, {...o, vertical: false});
    assert.deepEqual([small.pictureWidth, small.pictureHeight], [100, 50], 'never bigger than the window');
});

test('the clock at the side takes as few lines as fit', () => {
    assert.deepEqual(clockLayouts('Fri Dec 25\u2002 14:05'),
        [['Fri Dec 25 14:05'], ['Fri Dec 25', '14:05'], ['Fri', 'Dec', '25', '14:05'], ['Fri', 'Dec', '25', '14', '05']]);
    assert.deepEqual(clockLayouts('Dec 25 2∶05 PM')[1], ['Dec 25', '2∶05 PM']);
    assert.deepEqual(clockLayouts('14:05').at(-1), ['14', '05']);
    assert.deepEqual(clockLayouts('Friday')[0], ['Friday']);
});

test('titles are one line, and follow GNOME’s text size', () => {
    assert.equal(oneLine(' a\n b\t c '), 'a b c');
    assert.equal(oneLine(null), '');
    assert.equal(fontSize(14), 'font-size: 10.5pt');
});

test('Evolution’s helpers count for Evolution', () => {
    assert.equal(ownerOf('org.gnome.Evolution-alarm-notify'), 'org.gnome.Evolution');
    assert.equal(ownerOf('org.telegram.desktop.desktop'), 'org.telegram.desktop');
});

test('a tile is a little smaller than the bar, and its icon fits in it', () => {
    assert.deepEqual(tileSize(48, 8), {inset: 3, tile: 42, icon: 32});
    assert.deepEqual(tileSize(36, 6), {inset: 2, tile: 32, icon: 24});
    assert.deepEqual(tileSize(24, 8), {inset: 1, tile: 22, icon: 12}, 'an icon stays large enough to see');
});

test('the highlight of an app, in the colours somebody chose', () => {
    const css = (chosen, state) => tileCss({
        get: key => chosen[key] ?? {
            'highlight-appicon-hover': true, 'highlight-roundness-apps': -1, 'focus-highlight': true,
            'focus-highlight-dominant': false, 'focus-highlight-color': '#ffffff', 'focus-highlight-opacity': 10,
        }[key],
        isChosen: key => key in chosen,
    }, {iconColor: () => null, ...state});
    const hover = {'highlight-appicon-hover-background-color': '#ff0000'};
    const pressed = {'highlight-appicon-pressed-background-color': '#0000ff'};
    const focus = {'focus-highlight-color': '#00ff00', 'focus-highlight-opacity': 50};
    const RED = 'background-color: rgba(255,0,0,1)', BLUE = 'background-color: rgba(0,0,255,1)', GREEN = 'background-color: rgba(0,255,0,0.5)';
    assert.equal(css({}, {hover: true, pressed: true, focused: true}), '', 'left alone, it is the stylesheet\'s');
    assert.equal(css(hover, {hover: true}), RED);
    assert.equal(css(hover, {keyFocus: true}), RED);
    assert.equal(css({...hover, ...pressed}, {hover: true, pressed: true}), BLUE);
    assert.equal(css(hover, {hover: true, pressed: true}), '');
    assert.equal(css({...hover, 'highlight-appicon-hover': false}, {hover: true}), '');
    assert.equal(css(hover, {hover: true, glides: true}), '', 'another extension draws it');
    assert.equal(css(focus, {focused: true}), GREEN);
    assert.equal(css(focus, {focused: true, hover: true}), '', 'the pointer\'s light goes first');
    assert.equal(css({...focus, 'highlight-appicon-hover': false}, {focused: true, hover: true}), GREEN, 'unless there is none');
    assert.equal(css({...focus, 'focus-highlight': false}, {focused: true}), '');
    assert.equal(css({'focus-highlight-dominant': true}, {focused: true, iconColor: () => ({r: 1, g: 2, b: 3, a: 1})}),
        'background-color: rgba(1,2,3,0.1)');
    assert.equal(css({'highlight-appicon-hover-border-radius': 7}, {}), 'border-radius: 7px');
    assert.equal(css({'highlight-appicon-hover-border-radius': 7, 'highlight-roundness-apps': 2}, {}), '', 'corners chosen on the Look page win');
});

test('text stays the theme\'s unless it couldn\'t be read', () => {
    const [black, white, grey] = ['#101010', '#f8f8f8', '#808080'].map(parse);
    assert.equal(needsDarkText(false, [black]), false);
    assert.equal(needsDarkText(false, [white]), true);
    assert.equal(needsDarkText(true, [black]), false);
    assert.equal(needsDarkText(true, [white]), true);
    assert.deepEqual([needsDarkText(false, [grey]), needsDarkText(true, [grey])], [false, true], 'in between, it is');
    assert.equal(needsDarkText(false, [{...white, a: 0.2}]), false, 'with more of the wallpaper than of the colour, too');
    assert.deepEqual([0.5, 0.15].map(behind => needsDarkText(false, [{...white, a: 0.4}], behind)), [true, false],
        'a thin white over a wallpaper, and over the dark overview');
    assert.equal(needsDarkText(false, [white, grey]), true, 'both ends of a gradient count');
});

test('one colour over another', () => {
    const red = {r: 255, g: 0, b: 0, a: 0.5}, blue = {r: 0, g: 0, b: 255, a: 1};
    assert.deepEqual(over(red, blue), {r: 128, g: 0, b: 128, a: 1});
    assert.deepEqual(over({...red, a: 0}, blue), blue);
    assert.deepEqual(over({...red, a: 0}, {...blue, a: 0}), {r: 0, g: 0, b: 0, a: 0});
});

test('something new knows what comes first and last in it', () => {
    const actor = (children = [], visible = true) => ({visible, get_children: () => children});
    const widget = (...args) => {
        const states = [];
        return {...actor(...args), states, add_style_pseudo_class: name => states.push(name)};
    };
    const alone = widget(), hidden = widget([widget()], false), first = widget([alone]), last = widget(), loose = widget();
    settle(widget([hidden, first, actor([loose]), last]));
    assert.deepEqual([first, last, alone].map(w => w.states), [['first-child'], ['last-child'], ['first-child', 'last-child']]);
    assert.deepEqual([hidden.states, loose.states], [[], []], 'what is hidden, or on a plain actor, is neither');
});
