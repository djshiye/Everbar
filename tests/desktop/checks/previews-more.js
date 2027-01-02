// Previews: their size, workspaces, the window menu, closing one, many of them, and a window opened meanwhile.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    await t.open('One', 'a', 'b', 'c');
    const {previews} = t.bar, {popup} = previews;
    const items = () => popup.list.get_children().filter(p => !p.leaving);
    const show = async () => {
        await t.move(960, 300);
        await t.until(() => !popup.visible, 3000);
        await t.over(t.app('One'));
        await t.until(() => popup.visible, 3000);
        await t.wait(400);
    };
    t.set('window-preview-size', 120);
    await show();
    const pictures = () => items().map(p => t.box(p._picture));
    check('the size is the height of the pictures', pictures().every(([, , , h]) => Math.abs(h - 120) <= 1));
    t.set('panel-position', 'LEFT');
    await t.wait(700);
    await show();
    check('with the bar at the side, the width', pictures().every(([, , w, h]) => w <= 120 && Math.abs(h - 120 * 9 / 16) <= 1));
    t.reset('panel-position');
    t.reset('window-preview-size');
    await t.wait(700);

    await show();
    const numbers = () => items().map(p => (p._workspace.visible ? p._workspace.text : ''));
    check('no numbers while all windows are here', numbers(), ['', '', '']);
    const manager = global.workspace_manager;
    t.window('b').change_workspace_by_index(1, false);
    await t.wait(300);
    check('with one elsewhere the pictures say where', numbers(), ['1', '2', '1']);

    const [px, py] = t.center(items()[1]);
    await t.move(px, py);
    await t.press(3);
    await t.wait(400);
    const menu = () => Main.wm._windowMenuManager._manager.activeMenu;
    check('its menu brings it here', menu()?._getMenuItems()[0].label.text, 'Move to Current Workspace');
    await t.move(960, 200);
    await t.wait(900);
    check('the pictures stay while the menu is open', popup.visible);
    menu()._getMenuItems()[0].activate(null);
    menu()?.close();
    await t.wait(300);
    check('and it is here', t.window('b').get_workspace() === manager.get_active_workspace());
    check('then they go', await t.until(() => !popup.visible, 3000));

    await show();
    await t.touch(t.center(items()[0]._picture), [], 800);
    check('a finger that stays on a picture opens its menu too', await t.until(() => menu()?.isOpen ?? false, 1000));
    menu()?.close();
    await t.move(960, 200);
    await t.until(() => !popup.visible, 3000);

    // A style of the person's own for the names waits for its switch.
    const named = async () => {
        await show();
        const [icon] = items()[0]._header.get_children().filter(c => c instanceof imports.gi.St.Icon);
        const node = items()[0]._title.get_theme_node(), font = node.get_font(), {red, green, blue} = node.get_foreground_color();
        return [font.get_weight(), Math.round(font.get_size() / 1024), red, green, blue, icon.icon_size];
    };
    const theirs = await named();
    for (const [key, value] of [['font-weight', 'bold'], ['font-color', '#ff0000'], ['font-size', 20]])
        t.set(`window-preview-title-${key}`, value);
    t.set('window-preview-use-custom-icon-size', true);
    t.set('window-preview-custom-icon-size', 30);
    check('a style for the names that is switched off does nothing', await named(), theirs);
    t.set('window-preview-manual-styling', true);
    const own = await named();
    check('and is there when it is on', [own[0], own[1] !== theirs[1], ...own.slice(2)], [700, true, 255, 0, 0, 30]);
    for (const key of ['title-font-weight', 'title-font-color', 'title-font-size', 'use-custom-icon-size', 'custom-icon-size', 'manual-styling'])
        t.reset(`window-preview-${key}`);

    await show();
    await t.open('One', 'd');
    check('a window opened meanwhile joins them', await t.until(() => items().length === 4, 2000));
    await t.over(items()[0]);
    await t.click(items()[0]._close);
    check('a closed one leaves', await t.until(() => popup.list.get_n_children() === 3, 3000));
    await t.wait(300);
    const [x, , w] = t.box(popup), [lx, , lw] = t.box(popup.list);
    check('and the pop-up fits the rest', [lx >= x, lx + lw <= x + w], [true, true]);

    await t.open('One', ...Array.from({length: 7}, (_, i) => `more ${i}`));
    await show();
    check('too many for the screen: the ends fade', popup.scroll.has_style_class_name('overflows'));
    await t.closeAll();
});
