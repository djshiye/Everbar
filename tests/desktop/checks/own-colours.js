// A bar in a colour of the person's own: everything on it stays readable and its highlights stay as strong as they
// are, in both of GNOME's styles, in the overview and on the previews.
t.checks(async check => {
    const {Gio} = imports.gi;
    await t.closeAll();
    await t.move(960, 300);
    const look = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const view = t.view(), {panel, showApps} = view, {previews} = t.bar;
    const {dateMenu, quickSettings} = Main.panel.statusArea;
    const under = (actor, name) => actor.has_style_class_name?.(name) ? actor
        : actor.get_children().map(c => under(c, name)).find(Boolean);
    const clock = under(dateMenu, 'clock');
    const brightness = ({red, green, blue}) => (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
    const light = actor => brightness(actor.get_theme_node().get_foreground_color()) > 0.5;
    const KEYS = ['trans-use-custom-bg', 'trans-bg-color', 'trans-use-custom-opacity', 'trans-panel-opacity'];
    const paint = async (colour, opacity = 0.95) => {
        t.set('trans-use-custom-bg', true);
        t.set('trans-bg-color', colour);
        t.set('trans-use-custom-opacity', true);
        t.set('trans-panel-opacity', opacity);
        await t.wait(250);
    };
    const unpaint = async () => {
        KEYS.forEach(t.reset);
        await t.wait(250);
    };
    const style = async scheme => {
        look.set_string('color-scheme', scheme);
        await t.wait(500);
    };
    /** Whether the text is light: of the clock, Quick Settings, Show Apps and a window's name. */
    const text = () => [clock, quickSettings, showApps._icon, t.app('One')._title].map(light);
    const all = on => [on, on, on, on];
    const OURS = ['on-light', 'everbar-own-text', 'everbar-dark-text', 'everbar-light-text'];
    const classes = () => OURS.filter(name => panel.has_style_class_name(name));
    const BLACK = '#1e2025', WHITE = '#f4f4f6';

    t.set('show-window-titles', true);
    await t.open('One', 'a');
    await t.wait(300);
    for (const [scheme, name, isDark] of [['default', 'Dark Style', true], ['prefer-light', 'Light Style', false]]) {
        await style(scheme);
        check(`${name}: the theme's own text`, [text(), classes()], [all(isDark), isDark ? [] : ['on-light']]);
        await paint(BLACK);
        check(`${name}: light text on a dark bar`, text(), all(true));
        await paint(WHITE);
        check(`${name}: dark text on a light bar`, text(), all(false));
        await paint(isDark ? WHITE : BLACK, 0.15);
        check(`${name}: the theme's again on one that is nearly clear`, text(), all(isDark));
        await paint(isDark ? WHITE : BLACK);
        Main.overview.show();
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
        await t.wait(300);
        check(`${name}: readable in the overview too`, text(), all(!isDark));
        Main.overview.hide();
        await t.until(() => !Main.overview.visible);
        await unpaint();
        check(`${name}: nothing stays behind`, [text(), classes()], [all(isDark), isDark ? [] : ['on-light']]);
    }

    // ---- as strong as GNOME's own highlights ------------------------------
    const strength = actor => Math.round((actor.get_theme_node().get_box_shadow()?.color.alpha ?? 0) / 2.55);
    const highlights = async () => {
        await t.over(dateMenu);
        await t.wait(250);
        // GNOME lights up the clock in its button, not the button with it.
        const seen = [strength(dateMenu), strength(clock)];
        await t.over(quickSettings);
        await t.wait(250);
        seen.push(strength(quickSettings));
        await t.press();
        await t.wait(300);
        seen.push(strength(quickSettings));
        quickSettings.menu.close();
        await t.move(960, 300);
        await t.wait(250);
        return seen;
    };
    const usual = await highlights();
    await paint(BLACK);
    check('Light Style on a dark bar: the same highlights', await highlights(), usual);
    await unpaint();
    await style('default');
    await paint(WHITE);
    check('Dark Style on a light bar: the same highlights', await highlights(), usual);

    // ---- the previews, on a ground of their own ---------------------------
    const names = async () => {
        previews.openFor(t.app('One'));
        await t.wait(300);
        const seen = light(under(previews.popup.list, 'everbar-preview-title'));
        previews.close(true);
        await t.wait(200);
        return seen;
    };
    t.set('preview-use-custom-opacity', true);
    t.set('preview-custom-opacity', 90);
    check('Dark Style: dark names on light previews', await names(), false);
    await paint(BLACK);
    check('light ones on dark previews', await names(), true);
    await style('prefer-light');
    check('Light Style: light names on dark previews', await names(), true);
    await unpaint();
    check('dark ones on the style\'s own ground', await names(), false);
    for (const key of ['preview-use-custom-opacity', 'preview-custom-opacity', 'show-window-titles'])
        t.reset(key);
    look.reset('color-scheme');
    await t.wait(300);

    // ---- with GNOME's own bar at the top as well, which keeps its look ----
    t.set('stockgs-keep-top-panel', true);
    await t.wait(700);
    await paint(WHITE);
    const ours = t.view().panel.statusArea;
    const icon = actor => (actor.visible ? actor.has_style_class_name?.('system-status-icon') ? actor
        : actor.get_children().map(icon).find(Boolean) : null);
    const parts = ({dateMenu: date, quickSettings: quick}) => [under(date, 'clock'), icon(quick)];
    const seen = what => [parts(Main.panel.statusArea), parts(ours)].map(list => list.map(part => (part ? what(part) : null)));
    check('each bar\'s clock and icons fit that bar', seen(light), [[true, true], [false, false]]);
    t.set('tray-size', 24);
    await t.wait(300);
    const size = part => Math.round(part.get_theme_node().get_length(part.text === undefined ? 'icon-size' : 'font-size'));
    const [gnomes, own] = seen(size);
    check('"Text and icon size" is for Everbar\'s', [gnomes.includes(24), own], [false, [24, 24]]);
    t.reset('tray-size');
    const {menu} = dateMenu;
    const openFrom = async button => {
        await t.click(button);
        await t.until(() => menu.isOpen, 2000);
        await t.wait(300);
        const at = t.box(menu.box), middle = Main.layoutManager.primaryMonitor.height / 2;
        const side = at[1] < middle - 200 ? 'top' : 'bottom';
        menu.close();
        await t.until(() => !Main.modalCount);
        await t.move(960, 300);
        await t.wait(300);
        return [side, menu._boxPointer.has_style_class_name('everbar-above')];
    };
    check('a menu opens beside the bar it is opened from', [await openFrom(dateMenu), await openFrom(ours.dateMenu), await openFrom(dateMenu)],
        [['top', false], ['bottom', true], ['top', false]]);
    t.reset('stockgs-keep-top-panel');
    await unpaint();
    await t.wait(700);
    await t.closeAll();
});
