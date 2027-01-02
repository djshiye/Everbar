// What other extensions do to GNOME's clock and system menu is the same on every bar, lying or standing; and
// GNOME's own bar gets everything back as it has it.
t.checks(async check => {
    const {Gio, St: S} = imports.gi;
    const {panel: gnome, sessionMode} = Main, {dateMenu, quickSettings} = gnome.statusArea;
    check('two screens', Main.layoutManager.monitors.length > 1);
    if (Main.layoutManager.monitors.length < 2)
        return;
    await t.closeAll();
    await t.move(900, 400);
    const on = (role, look) => [0, 1].map(i => look(t.view(i).panel.statusArea[role], t.view(i)));
    const all = (actor, kind) => !actor.visible ? [] : [...actor instanceof kind ? [actor] : [], ...actor.get_children().flatMap(c => all(c, kind))];
    const size = actor => t.box(actor).slice(2);
    const words = () => on('dateMenu', b => all(b, S.Label).map(l => l.text));
    const both = (what, seen, want = seen[0]) => check(`${what}, on both bars`, seen, [want, want]);
    const edge = async name => {
        t.set('panel-position', name);
        await t.wait(700);
    };
    const look = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    look.set_boolean('clock-show-weekday', false);
    look.set_boolean('clock-show-date', false);
    await t.wait(200);

    // ---- a clock in place of GNOME's --------------------------------------
    const usual = dateMenu._clockDisplay, box = usual.get_parent(), TIME = usual.text;
    const own = new S.Label({style_class: 'clock'});
    const comes = () => {
        usual.hide();
        box.insert_child_above(own, usual);
    };
    comes();
    for (const [how, write] of [
        ['as GNOME does', () => (own.text = '14:01 o\'clock')],
        ['another way', () => own.clutter_text.set_text('14:02 o\'clock')],
    ]) {
        write();
        await t.wait(100);
        both(`another clock, written ${how}`, words(), [own.text]);
    }
    own.clutter_text.set_markup('<b>14</b>:<span size="150%">03</span>');
    await t.wait(200);
    both('in two sizes', on('dateMenu', size), size(dateMenu));
    check('which is a picture', words()[1], []);
    own.clutter_text.set_text('14:04');
    own.style = 'font-size: 8pt';
    await t.wait(200);
    both('plain again, and smaller', on('dateMenu', b => all(b, S.Label).map(l => [l.text, ...size(l)])), [['14:04', ...size(own)]]);
    await edge('LEFT');
    both('at the side it is the only one', words(), ['14:04']);
    box.remove_child(own);
    usual.show();
    await t.wait(200);
    both('without it GNOME\'s is back', words(), [TIME]);
    comes();
    await t.wait(200);
    both('it may come there as well', words(), ['14:04']);
    own.destroy();
    usual.show();
    await edge('BOTTOM');
    both('GNOME\'s own at the end', words(), [usual.text]);

    // ---- GNOME's clock in a box of another extension ----------------------
    look.set_boolean('clock-show-date', true);
    const shows = () => on('dateMenu', b => all(b, S.Label).map(l => l.text.split('\n').length > 1));
    const inBox = () => {
        const outer = new S.BoxLayout({style_class: 'clock'});
        box.remove_child(usual);
        outer.add_child(usual);
        outer.add_child(new S.Icon({icon_name: 'weather-clear-symbolic', icon_size: 16, y_align: 2}));
        box.insert_child_at_index(outer, 1);
        return outer;
    };
    const outOf = outer => {
        outer.remove_child(usual);
        box.insert_child_at_index(usual, 1);
        outer.destroy();
    };
    const within = () => on('dateMenu', (b, {panel}) => {
        const [x, y, w, h] = t.box(panel);
        return [S.Label, S.Icon].flatMap(kind => all(b, kind)).every(a => (([ax, ay, aw, ah]) => ax >= x && ay >= y && ax + aw <= x + w && ay + ah <= y + h)(t.box(a)));
    });
    for (const [name, lines] of [['BOTTOM', false], ['LEFT', true]]) {
        await edge(name);
        const outer = inBox();
        await t.wait(300);
        const wrapped = [shows(), within(), on('dateMenu', b => all(b, S.Icon).length)];
        look.set_boolean('clock-show-weekday', true);
        await t.wait(300);
        const longer = [shows(), within()];
        outOf(outer);
        look.set_boolean('clock-show-weekday', false);
        await t.wait(300);
        check(`${name}: GNOME's clock with another's picture beside it, and alone again`, [wrapped, longer, shows(), within()],
            [[[[lines], [lines]], [true, true], [1, 1]], [[[lines], [lines]], [true, true]], [[lines], [lines]], [true, true]]);
    }
    // The bar that comes back to the bottom had it taken out and put in while it stood.
    await edge('BOTTOM');
    both('the clock is on one line there', shows(), [false]);

    // ---- GNOME's clock with the words of another extension ----------------
    const again = async () => {
        sessionMode.pushMode('unlock-dialog');
        await t.wait(500);
        sessionMode.popMode('unlock-dialog');
        await t.wait(1200);
    };
    const WORDS = 'Sat 2 Jan  14:05', IN_LINES = 'Sat|2|Jan|14:05';
    for (const [how, write] of [
        ['words', () => usual.set_text(WORDS)],
        ['colours', () => usual.clutter_text.set_markup(WORDS.replace('14:05', '<span foreground="#ffcc00">14:05</span>'))],
    ]) {
        // Whenever GNOME has written its own.
        const id = usual.connect('notify::text', () => usual.text !== WORDS && write());
        write();
        await edge('LEFT');
        const lines = () => on('dateMenu', b => all(b, S.Label).map(l => l.text.replaceAll('\n', '|')));
        both(`GNOME's clock in another's ${how}, at the side`, lines(), [IN_LINES]);
        dateMenu._clock.notify('clock');
        await t.wait(200);
        both('also a minute later', lines(), [IN_LINES]);
        await again();
        both('and after unlocking', lines(), [IN_LINES]);
        await edge('BOTTOM');
        dateMenu._clock.notify('clock');
        t.set('panel-positions', JSON.stringify({[t.view(0).screen.id]: 'BOTTOM', [t.view(1).screen.id]: 'LEFT'}));
        await t.wait(700);
        check('one bar at the bottom, the other one at the side', lines(), [[WORDS], [IN_LINES]]);
        t.reset('panel-positions');
        await edge('BOTTOM');
        both('both at the bottom', on('dateMenu', size));
        usual.disconnect(id);
        usual.clutter_text.set_text(WORDS);
        await edge('BOTTOM');
        both('back at the bottom', words(), [WORDS]);
    }
    usual.text = 'Saturday 2 January  14:05';
    await edge('LEFT');
    both('a day too long for the bar: the time stays whole', on('dateMenu', b => all(b, S.Label)[0].text.split('\n').at(-1)), '14:05');
    await edge('BOTTOM');
    dateMenu._clock.notify('clock');

    // ---- a bar at the side ------------------------------------------------
    await edge('LEFT');
    look.set_boolean('clock-show-date', false);
    await t.wait(200);
    both('only the time', words(), [usual.text]);
    usual.text = '9:41';        // as GNOME writes it every minute
    await t.wait(100);
    both('which goes on', words(), ['9:41']);
    look.set_boolean('clock-show-date', true);
    await t.wait(200);
    look.set_boolean('clock-show-weekday', true);
    await t.wait(300);
    both('with the weekday too the time keeps its colon', on('dateMenu', b => /\d:\d\d( .M)?$/.test(all(b, S.Label)[0].text)), true);
    look.set_boolean('clock-show-weekday', false);
    const fits = () => on('dateMenu', (b, view) => all(b, S.Label)[0].get_preferred_width(-1)[1] <= view.clockRoom);
    t.set('panel-top-bottom-padding', 5);
    await t.wait(400);
    both('less room: the clock takes more lines', fits(), true);
    t.reset('panel-top-bottom-padding');
    await t.wait(400);
    // Letters of another size: it is written for them, and at once.
    t.set('tray-size', 20);
    await t.wait(300);
    both('larger letters: it still fits', fits(), true);
    await again();
    both('also after unlocking', fits(), true);
    t.reset('tray-size');
    look.set_double('text-scaling-factor', 1.5);
    await t.wait(500);
    both('GNOME\'s own larger text', fits(), true);
    look.reset('text-scaling-factor');
    await t.wait(500);
    t.set('panel-size', 100);
    t.set('panel-lengths', JSON.stringify(Object.fromEntries([0, 1].map(i => [t.view(i).screen.id, -1]))));
    await t.wait(700);
    const long = () => [0, 1].map(i => t.box(t.view(i).panel)[3]);
    const held = () => [0, 1].map(i => {
        const {panel} = t.view(i), [, top,, height] = t.box(panel);
        return all(panel.statusArea.quickSettings, S.Icon).map(t.box).every(([, y,, h]) => y >= top && y + h <= top + height);
    });
    const before = long(), more = [1, 2, 3, 4].map(() => new S.Icon({icon_name: 'face-smile-symbolic', style_class: 'system-status-icon'}));
    for (const icon of more) {
        quickSettings._indicators.add_child(icon);
        await t.wait(150);
    }
    await t.wait(300);
    both('a bar as long as what is on it grows with it', held(), true);
    more.forEach(icon => icon.destroy());
    await t.wait(500);
    check('and gets shorter again', long(), before);
    for (const key of ['panel-lengths', 'panel-size'])
        t.reset(key);
    await edge('BOTTOM');
    look.reset('clock-show-weekday');
    look.reset('clock-show-date');

    // ---- icons of their own in the system menu ----------------------------
    const status = quickSettings._indicators;
    const last = look => on('quickSettings', b => look((b === quickSettings ? status : b.copyOf?.(status) ?? b.get_first_child()).get_last_child()));
    const icon = new S.Icon({icon_name: 'face-cool-symbolic', icon_size: 16, opacity: 90}), extra = new S.BoxLayout({style: 'background-color: #803; padding: 4px;', y_align: 2});
    status.add_child(icon);
    await t.wait(200);
    both('an icon in its own size, half there', last(a => [...size(a), a.opacity]));
    icon.set({opacity: 255, icon_size: 20});
    await t.wait(200);
    both('which changes', last(a => [...size(a), a.opacity]), [...size(icon), 255]);
    icon.destroy();
    extra.add_child(new S.Label({text: '42%'}));
    status.add_child(extra);
    await t.wait(200);
    const colour = a => a.get_theme_node?.().get_background_color().to_string();
    both('a box in its own colour', last(a => [...size(a), colour(a)]), [...size(extra), '#880033ff']);
    extra.style = 'background-color: #063; padding: 4px;';
    await t.wait(200);
    both('and in another', last(colour), '#006633ff');
    extra.destroy();

    // ---- what GNOME has hidden, until it shows it -------------------------
    const icons = () => on('quickSettings', b => all(b, S.Icon).map(i => [i.gicon?.to_string(), ...size(i)].join(' ')));
    const shown = icons()[0], later = status.get_children().filter(c => !c.visible && c.get_first_child() instanceof S.Icon).slice(0, 3);
    both('the same icons in the system menu', icons());
    for (const box of [...later].reverse()) {
        box.get_first_child().icon_name = `face-${['smile', 'cool', 'angry'][later.indexOf(box)]}-symbolic`;
        box.get_first_child().visible = true;
        box.visible = true;
        await t.wait(100);
    }
    both('more of them, and in the same order', icons());
    check('all three are there', icons()[0].length, shown.length + 3);
    later.forEach(box => [box.get_first_child(), box].forEach(a => (a.visible = false)));
    await t.wait(200);
    both('and gone again', icons(), shown);

    // ---- with a size of the person's own ----------------------------------
    t.set('tray-size', 26);
    await t.wait(300);
    const late = new S.Icon({icon_name: 'face-smile-symbolic', style_class: 'system-status-icon'});
    status.add_child(late);
    await t.wait(300);
    const iconSize = a => a.get_theme_node().get_length('icon-size');
    both('icons in the size that was chosen', last(iconSize), 26);
    late.style = 'color: #ff0000';
    await t.wait(300);
    both('also when its extension colours it', last(a => [iconSize(a), a.get_theme_node().get_foreground_color().to_string()]), [26, '#ff0000ff']);
    t.reset('tray-size');
    await t.wait(300);
    both('which stays, the size goes', last(a => [a.style, iconSize(a) < 26]), ['color: #ff0000', true]);
    late.destroy();

    // ---- GNOME's own bar --------------------------------------------------
    const order = () => gnome._rightBox.get_children().map(c => c.get_first_child()).filter(b => b === quickSettings || b === gnome.statusArea.keyboard || b === gnome.statusArea.a11y);
    t.set('stockgs-keep-top-panel', true);
    await t.wait(600);
    check('kept at the top: the system menu is the last one', order().at(-1) === quickSettings, true);
    // Everything beside what it was beside, for Everbar takes the clock, the system menu and Activities out.
    const neighbours = () => [gnome._leftBox, gnome._centerBox, gnome._rightBox].map(b => b.get_children()
        .map(c => Object.keys(gnome.statusArea).find(role => gnome.statusArea[role].container === c)).join(' '));
    const {Button} = await import('resource:///org/gnome/shell/ui/panelMenu.js');
    const guests = [['left', 1], ['left', 0], ['center', 1], ['center', 0], ['right', gnome._rightBox.get_n_children() - 1], ['right', -1]].map(([side, at], i) => {
        const button = new Button(0.5, `guest ${i}`, true);
        button.add_child(new S.Icon({icon_name: 'face-smile-symbolic', style_class: 'system-status-icon'}));
        return gnome.addToStatusArea(`guest${i}`, button, at, side);
    });
    const placed = neighbours();
    for (const keep of [false, true]) {
        t.set('stockgs-keep-top-panel', keep);
        await t.wait(600);
    }
    check('and the icons of other extensions are where they were', neighbours(), placed);
    guests.forEach(button => button.destroy());
    t.reset('stockgs-keep-top-panel');
    await t.wait(600);
    sessionMode.pushMode('unlock-dialog');
    await t.wait(700);
    const seen = Object.keys(gnome.statusArea).filter(role => gnome.statusArea[role]?.container?.visible && ['activities', 'dateMenu', 'quickSettings'].includes(role));
    sessionMode.popMode('unlock-dialog');
    await t.wait(1200);
    check('on the lock screen it has what GNOME wants there', seen, ['quickSettings']);
    check('and then the bars are back', [global.everbar.panels.length, gnome.statusArea.dateMenu.visible], [2, true]);
});
