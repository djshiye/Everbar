// The bar on another screen is no lesser one: the same layout where that is wanted, its clock and icons are its own,
// and GNOME's menus open, change over and keep the bar out there as they do on the main one.
t.checks(async check => {
    const {Gio, St: S} = imports.gi;
    const {layoutManager: lm, panel: gnome} = Main;
    check('two screens', lm.monitors.length > 1);
    if (lm.monitors.length < 2)
        return;
    await t.closeAll();
    const rest = () => t.move(900, 400);
    await rest();
    const ids = () => [0, 1].map(i => t.view(i).items.filter(x => x.actor.visible).map(x => x.id));
    const LAYOUT = 'panel-element-positions', SAME = `${LAYOUT}-monitors-sync`;
    const usual = ids();
    check('the same things on both', usual[0], usual[1]);

    // ---- the layout -------------------------------------------------------
    const few = [{element: 'taskbar', visible: true, position: 'centerMonitor'}, {element: 'showAppsButton', visible: false, position: 'stackedTL'}];
    const screen = i => t.view(i).screen.id;
    t.set(SAME, false);
    t.set(LAYOUT, JSON.stringify({[screen(1)]: few}));
    await t.wait(400);
    const [main, other] = ids();
    check('a layout of its own', [main, other.includes('showAppsButton')], [usual[0], false]);
    t.set(SAME, true);
    await t.wait(400);
    // The main screen has none of its own here, so the one there is goes for both.
    check('"Same layout on every screen" goes for both', [ids()[0], ids()[0].includes('showAppsButton')], [ids()[1], false]);
    t.set(LAYOUT, JSON.stringify({[screen(0)]: few}));
    await t.wait(400);
    check('a screen that is new gets the main one\'s', ids()[1], ids()[0]);
    t.reset(LAYOUT);
    t.reset(SAME);
    await t.wait(400);
    check('and back', ids(), usual);

    // ---- what a theme can go by -------------------------------------------
    const misled = actor => {
        const children = actor.get_children(), shown = children.filter(c => c.visible);
        const own = !(actor instanceof S.Widget) ? [] : children.filter(c => c instanceof S.Widget &&
            (c.has_style_pseudo_class('first-child') !== (c === shown[0]) || c.has_style_pseudo_class('last-child') !== (c === shown.at(-1))));
        return [...own.map(c => c.name ?? c.style_class ?? String(c)), ...children.flatMap(misled)];
    };
    check('everything on it knows whether it is the first or the last in its box', misled(t.view(1).panelBox), []);

    // ---- its clock and icons ----------------------------------------------
    const {dateMenu, quickSettings} = gnome.statusArea;
    const second = t.view(1), {dateMenu: clock, systemMenu: system} = second.mirrors;
    const isOpen = () => [dateMenu.menu.isOpen, quickSettings.menu.isOpen];
    const close = async () => {
        [dateMenu, quickSettings].forEach(b => b.menu.close());
        await t.until(() => !isOpen().includes(true), 2000);
        await rest();
        await t.wait(200);
    };
    const all = (actor, kind) => [...actor instanceof kind && actor.visible ? [actor] : [], ...actor.visible ? actor.get_children().flatMap(c => all(c, kind)) : []];
    const lit = button => all(button, S.Label).some(l => (l.get_theme_node().get_box_shadow()?.color.alpha ?? 0) > 0);
    const active = button => button.has_style_pseudo_class('active');
    const both = look => [dateMenu, clock].map(look);
    const pointing = [];
    for (const button of [dateMenu, clock]) {
        await t.over(button);
        await t.wait(300);
        pointing.push(both(lit));
    }
    check('the clock that is pointed at lights up, and only that', pointing, [[true, false], [false, true]]);
    for (const [name, button, want] of [['main', dateMenu, [true, false]], ['second', clock, [false, true]]]) {
        await t.click(button);
        await t.until(() => dateMenu.menu.isOpen, 2000);
        await t.over(dateMenu.menu.actor);
        await t.wait(300);
        check(`${name} bar: so does the one whose menu is open`, [both(active), both(lit)], [want, want]);
        await close();
    }
    const {_volumeOutput: volume} = quickSettings, {_indicator: speaker} = volume;
    const {visible: wasVisible, gicon} = speaker;
    let steps = 0;
    volume._onScroll = () => steps++;
    speaker.visible = true;
    speaker.icon_name = 'audio-volume-high-symbolic';
    await t.wait(300);
    check('an icon that comes up comes up on both', [quickSettings, system].map(b => all(b, S.Icon).some(i => i.gicon?.to_string() === speaker.gicon.to_string())), [true, true]);
    const [x, y] = t.box(quickSettings), at = t.center(speaker);
    for (const button of [quickSettings, system]) {
        const [left, top] = t.box(button);
        await t.move(left + at[0] - x, top + at[1] - y);
        await t.scroll(-1);
        await t.wait(100);
        check(`the wheel over ${button === system ? 'the same icon there' : 'GNOME\'s volume icon'}`, steps, button === system ? 2 : 1);
    }
    delete volume._onScroll;
    speaker.gicon = gicon;
    speaker.visible = wasVisible;
    t.set('tray-size', 24);
    await t.wait(300);
    const sizes = () => [quickSettings, system].map(b => [...new Set(all(b, S.Icon).map(i => i.get_theme_node().get_length('icon-size')))]);
    check('icons in a size of one\'s own', sizes(), [[24], [24]]);
    const late = new S.Icon({icon_name: 'face-smile-symbolic', style_class: 'system-status-icon'});
    quickSettings._indicators.add_child(late);
    await t.wait(300);
    check('also one that came later', [sizes(), all(system, S.Icon).length], [[[24], [24]], all(quickSettings, S.Icon).length]);
    late.destroy();
    t.reset('tray-size');
    const {_clockDisplay: usualClock} = dateMenu, foreign = new S.Label({style_class: 'clock', text: '2 Jan\n14:05:01', style: 'font-size: 8pt'});
    usualClock.hide();
    usualClock.get_parent().insert_child_above(foreign, usualClock);
    await t.wait(300);
    const texts = both(b => all(b, S.Label).map(l => [l.text, ...t.box(l).slice(2)]));
    check('another extension\'s clock in place of GNOME\'s is on both, in its own size', [texts[1], texts[1].length], [texts[0], 1]);
    foreign.destroy();
    usualClock.show();
    await rest();

    // ---- on bars at the side ----------------------------------------------
    const wm = new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'}), mutter = new Gio.Settings({schema_id: 'org.gnome.mutter'});
    mutter.set_boolean('dynamic-workspaces', false);
    wm.set_int('num-workspaces', 5);
    const everything = t.view().elements.map(e => ({...e, visible: true}));
    t.set(LAYOUT, JSON.stringify({[screen(0)]: everything, [screen(1)]: everything}));
    const lines = button => all(button, S.Label)[0].text.split('\n').length > 1;
    const spills = i => {
        const {panel} = t.view(i), [left, top, width, height] = t.box(panel);
        return ['activities', 'dateMenu', 'quickSettings'].flatMap(role => all(panel.statusArea[role], S.Widget)).map(t.box)
            .filter(([bx, by, bw, bh]) => bx < left || by < top || bx + bw > left + width || by + bh > top + height).length;
    };
    for (const [edges, want] of [[['LEFT', 'LEFT'], [true, true]], [['LEFT', 'BOTTOM'], [true, false]], [['BOTTOM', 'RIGHT'], [false, true]], [['BOTTOM', 'BOTTOM'], [false, false]]]) {
        t.set('panel-positions', JSON.stringify({[screen(0)]: edges[0], [screen(1)]: edges[1]}));
        await t.wait(600);
        check(`${edges.join(' and ')}: the clock on several lines at the side`, [0, 1].map(i => lines(t.view(i).panel.statusArea.dateMenu)), want);
        check(`${edges.join(' and ')}: nothing sticks out of the bar`, [0, 1].map(spills), [0, 0]);
    }
    for (const key of ['panel-positions', LAYOUT])
        t.reset(key);
    wm.reset('num-workspaces');
    mutter.reset('dynamic-workspaces');
    await t.wait(600);

    // ---- from one open menu to the next -----------------------------------
    /** On which bar the menu that is open belongs. */
    const where = () => {
        const source = gnome.menuManager.activeMenu?.sourceActor;
        return source ? Number(second.panel.contains(source)) : null;
    };
    for (const [name, from, to, bar] of [['main', dateMenu, quickSettings, 0], ['second', clock, system, 1]]) {
        await t.click(from);
        await t.until(() => dateMenu.menu.isOpen, 2000);
        const first = [...isOpen(), where()];
        await t.over(to);
        await t.wait(500);
        check(`${name} bar: with a menu open, pointing at the next opens that one`, [first, [...isOpen(), where()]],
            [[true, false, bar], [false, true, bar]]);
        await close();
    }
    t.set('stockgs-panelbtn-click-only', true);
    await t.click(clock);
    await t.until(() => dateMenu.menu.isOpen, 2000);
    await t.over(system);
    await t.wait(500);
    check('"only with a click" stops the pointer', isOpen(), [true, false]);
    await t.keys('Right');
    await t.wait(500);
    check('not the arrow keys, which stay on that bar', [isOpen()[0], where()], [false, 1]);
    await close();
    t.reset('stockgs-panelbtn-click-only');
    await t.click(clock);
    await t.until(() => dateMenu.menu.isOpen, 2000);
    await t.keys('Right');
    await t.wait(400);
    await t.keys('Left');
    await t.wait(500);
    check('there and back with the arrow keys', [dateMenu.menu.isOpen, where()], [true, 1]);
    await close();

    // ---- the numbers on the icons -----------------------------------------
    const pinned = global.settings.get_strv('favorite-apps');
    global.settings.set_strv('favorite-apps', ['org.test.One.desktop', 'org.test.Two.desktop']);
    t.set('isolate-monitors', false);
    t.set('hotkeys-overlay-combo', 'ALWAYS');
    t.set('hot-keys', true);
    await t.wait(400);
    const numbers = () => [0, 1].map(i => t.view(i).taskbar.buttons.filter(b => all(b, S.Label).some(l => l.has_style_class_name('everbar-number'))).length);
    check('numbers on the icons of the main bar', numbers(), [2, 0]);
    t.set('shortcut-overlay-on-secondary', true);
    await t.wait(200);
    check('or of every bar', numbers(), [2, 2]);
    t.reset('shortcut-overlay-on-secondary');
    t.set('isolate-monitors', true);
    await t.wait(400);
    check('each bar with its own windows has its own', numbers(), [2, 2]);
    global.settings.set_strv('favorite-apps', []);
    await t.wait(300);
    await t.open('One', 'a');
    await t.wait(300);
    check('also the first app on a bar that was empty', numbers(), [1, 0]);
    await t.closeAll();
    for (const key of ['hot-keys', 'hotkeys-overlay-combo', 'isolate-monitors'])
        t.reset(key);
    global.settings.set_strv('favorite-apps', pinned);
    await t.wait(300);

    // ---- the wheel --------------------------------------------------------
    t.set('scroll-panel-action', 'SWITCH_WORKSPACE');
    const desk = () => global.workspace_manager.get_active_workspace_index();
    await t.open('One', 'a');
    await t.over(clock);
    await t.scroll(1);
    await t.wait(400);
    check('the wheel over its clock', desk(), 1);
    await t.scroll(-1);
    await t.wait(400);
    t.reset('scroll-panel-action');
    await t.closeAll();
    await rest();

    // ---- a file that is held over it --------------------------------------
    t.set(LAYOUT, JSON.stringify({[screen(0)]: [{element: 'activitiesButton', visible: true, position: 'stackedTL'}]}));
    await t.open('One', '--drag', 'source');
    const held = [], [left, top, wide, high] = t.rect('source'), start = [left + wide / 2, top + high / 2];
    for (const {showApps, panel} of [t.view(0), second]) {
        for (const button of [showApps, panel.statusArea.activities]) {
            await t.carry(start, [[start[0] + 40, start[1] + 40], [...t.center(button), 900]], () => held.push(Main.overview.visible));
            Main.overview.hide();
            await t.until(() => !Main.overview.visible);
        }
    }
    check('a file held over Show Apps or Activities opens the overview', held, [true, true, true, true]);
    t.reset(LAYOUT);
    await t.closeAll();
    await rest();

    // ---- a bar that hides -------------------------------------------------
    t.set('intellihide', true);
    const out = () => [0, 1].map(i => t.view(i).hiding._shown);
    await t.until(() => !out().includes(true), 4000);
    const m = second.monitor;
    await t.move(m.x + m.width / 2, m.y + m.height / 2);
    await t.move(m.x + m.width / 2, m.y + m.height - 1);
    await t.until(() => out()[1], 3000);
    await t.click(clock);
    await t.until(() => dateMenu.menu.isOpen, 2000);
    await t.over(dateMenu.menu.actor);
    await t.wait(1500);
    check('it stays while its menu is open, and only it', [dateMenu.menu.isOpen, ...out()], [true, false, true]);
    await close();
    check('then it goes', await t.until(() => !out()[1], 4000));
    t.reset('intellihide');
    await t.wait(300);
});
