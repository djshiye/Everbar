// The menus of an app, of Show Apps, of Show Desktop and of the bar: what is in them, and every way to ask for one:
// the right button, the Menu key, and a finger that stays. And the settings window that they open.
t.checks(async check => {
    const {Gio, GLib} = imports.gi;
    await t.closeAll();
    await t.move(960, 300);
    const pinned = global.settings.get_strv('favorite-apps');
    global.settings.set_strv('favorite-apps', ['org.test.One.desktop', 'org.test.Three.desktop']);
    await t.open('One', 'a', 'b');
    const view = t.view(), {bar} = t;
    const texts = menu => menu._getMenuItems().filter(i => i.visible && i.label?.text).map(i => i.label.text);

    // ---- an app's ---------------------------------------------------------
    const appMenu = async button => {
        await t.click(button, 3);
        await t.until(() => button._menu?.isOpen, 2000);
        const shown = texts(button._menu._menu);
        button._menu.close();
        await t.wait(300);
        return shown;
    };
    const long = await appMenu(t.app('One'));
    check('an app\'s menu has its own items', [long.includes('New Window'), long.at(-1)], [true, 'Quit 2 Windows']);
    t.set('secondarymenu-contains-appmenu', false);
    check('they can go, also from a menu that was open before', await appMenu(t.app('One')), ['Quit 2 Windows']);
    check('an app that isn\'t open can still be opened', await appMenu(t.app('Three')), ['New Window']);
    t.reset('secondarymenu-contains-appmenu');
    check('and come back', await appMenu(t.app('One')), long);
    t.set('group-apps', false);
    t.set('group-apps-use-launchers', true);
    await t.wait(400);
    const quits = [];
    for (const button of view.taskbar.buttons.filter(b => b.app.get_id() === 'org.test.One.desktop'))
        quits.push((await appMenu(button)).filter(text => text.startsWith('Quit')));
    check('a window\'s own button quits that one or all, the pinned one all', quits,
        [['Quit 2 Windows'], ['Quit', 'Quit 2 Windows'], ['Quit', 'Quit 2 Windows']]);
    t.reset('group-apps');
    t.reset('group-apps-use-launchers');
    await t.wait(400);

    // ---- the bar's own ----------------------------------------------------
    const own = () => [...bar.openMenus].find(m => m.menu?.isOpen)?.menu ?? null;
    const closed = async () => {
        own()?.close();
        await t.until(() => !bar.openMenus.size, 2000);
    };
    /** What is in the menu that `ask` opens, or null. */
    const ownMenu = async ask => {
        await ask();
        const shown = await t.until(own, 1500) ? texts(own()) : null;
        await closed();
        return shown;
    };
    const box = t.box(view.taskbar);
    const empty = [box[0] + box[2] + 100, box[1] + box[3] / 2];
    const onBar = await ownMenu(async () => {
        await t.move(...empty);
        await t.press(3);
    });
    const onShowApps = await ownMenu(() => t.click(view.showApps, 3));
    const END = ['Lock Taskbar', 'Settings', 'Everbar Settings'];
    check('the bar\'s menu and Show Apps\' end alike', [onBar?.slice(-3), onShowApps?.slice(-3)], [END, END]);
    check('Show Desktop has the bar\'s menu', await ownMenu(() => t.click(view.desktopButton, 3)), onBar);

    // ---- with the keyboard and with a finger ------------------------------
    const byKey = actor => async () => {
        global.stage.set_key_focus(actor);
        await t.keys('Menu');
    };
    check('the Menu key on Show Apps', await ownMenu(byKey(view.showApps)), onShowApps);
    check('on Show Desktop', await ownMenu(byKey(view.desktopButton)), onBar);
    await byKey(view.desktopButton)();
    await t.until(own, 1500);
    check('the first item is ready for Enter', own()?._getMenuItems()[0].active ?? null);
    await closed();
    await byKey(t.app('One'))();
    check('on an app', await t.until(() => t.app('One')._menu?.isOpen, 1500));
    t.app('One')._menu?.close();
    global.stage.set_key_focus(null);
    await t.wait(300);
    const held = at => () => t.touch(at, [], 800);
    check('a finger that stays on Show Apps', await ownMenu(held(t.center(view.showApps))), onShowApps);
    check('without going to the apps as well', Main.overview.visible, false);
    check('on Show Desktop', await ownMenu(held(t.center(view.desktopButton))), onBar);
    check('on the empty bar', await ownMenu(held(empty)), onBar);
    await held(t.center(t.app('One')))();
    check('on an app', await t.until(() => t.app('One')._menu?.isOpen, 1500));
    t.app('One')._menu?.close();
    await t.wait(300);

    // ---- in the overview --------------------------------------------------
    const inOverview = async pick => {
        Main.overview.show();
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
        await t.click(view.showApps, 3);
        await t.until(own, 1500);
        own()._getMenuItems().find(pick).activate(null);
        await closed();
        const seen = await t.until(() => !Main.overview.visible, 2000);
        Main.overview.hide();
        await t.until(() => !Main.overview.visible);
        return seen;
    };
    t.set('context-menu-entries', JSON.stringify([{title: 'Nothing Much', cmd: 'true'}]));
    check('what a menu starts isn\'t left behind the overview', await inOverview(i => i.label?.text === 'Nothing Much'));
    t.reset('context-menu-entries');

    // ---- apps that stand in for one that isn't there ----------------------
    if (!GLib.find_program_in_path('gnome-extensions-app')) {
        const menu = () => ownMenu(async () => {
            await t.move(...empty);
            await t.press(3);
        });
        const folder = `${GLib.get_user_data_dir()}/applications`, id = 'com.mattjakeman.ExtensionManager.desktop';
        const find = () => Boolean(bar.apps.lookup(id));
        check('no item for a program that isn\'t installed', (await menu()).includes('Extensions'), false);
        GLib.mkdir_with_parents(folder, 0o755);
        GLib.file_set_contents(`${folder}/${id}`, '[Desktop Entry]\nType=Application\nName=Extension Manager\nExec=true\n');
        await t.until(find, 8000);
        check('the item for extensions finds Extension Manager too', (await menu()).includes('Extensions'));
        GLib.unlink(`${folder}/${id}`);
        await t.until(() => !find(), 8000);
    }

    // ---- the settings window ----------------------------------------------
    const memory = t.settingsOf('window-memory');
    const settings = () => global.get_window_actors().map(a => a.meta_window).filter(w => w.get_wm_class() === 'org.gnome.Shell.Extensions');
    const ask = async () => {
        await t.click(view.showApps, 3);
        await t.until(own, 1500);
        own()._getMenuItems().at(-1).activate(null);
        await closed();
    };
    check('nor are the settings', await inOverview(i => i.label?.text === 'Everbar Settings'));
    check('Everbar Settings opens', await t.until(() => t.focus() === 'Everbar', 15000));
    await t.wait(500);
    const cover = async () => {
        t.window('a').maximize();
        Main.activateWindow(t.window('a'));
        await t.until(() => t.focus() === 'a', 2000);
        await t.wait(200);
    };
    await cover();
    await ask();
    check('once more brings it to the front', [await t.until(() => t.focus() === 'Everbar', 3000), settings().length], [true, 1]);
    await cover();
    // What the program of the desktop icons does, which can't bring a window to the front itself.
    memory.set_string('request', 'page:desktop-icons');
    check('so does asking for the page of a part', await t.until(() => t.focus() === 'Everbar', 3000));
    check('which the window then answers', await t.until(() => memory.get_string('request') === '', 3000));

    // GNOME shows one such window at a time, also of two extensions.
    settings()[0]?.delete(global.get_current_time());
    await t.until(() => !settings().length, 4000);
    const {_extensions: known} = Main.extensionManager;
    known.set('other@test', {uuid: 'other@test', state: 2, metadata: {name: 'Another One'}});
    const theirs = Gio.Subprocess.new(['gjs', '-c', `
        imports.gi.versions.Gtk = '4.0';
        const {GLib, Gtk} = imports.gi;
        GLib.set_prgname('org.gnome.Shell.Extensions');
        Gtk.init();
        new Gtk.Window({title: 'Another One', default_width: 400, default_height: 300}).present();
        new GLib.MainLoop(null, false).run();`], 0);
    await t.until(() => settings().length, 8000);
    await cover();
    const news = () => Main.messageTray.getSources().flatMap(s => s.notifications).map(n => n.title);
    const before = news();
    await ask();
    check('another extension\'s window that is in the way comes to the front', await t.until(() => t.focus() === 'Another One', 3000));
    check('with a word about it', news().filter(title => !before.includes(title)), ['The settings of Another One are still open']);
    memory.set_string('request', 'page:system-monitor');
    await t.wait(300);
    check('and nothing is left for the next window', memory.get_string('request'), '');
    Main.messageTray.getSources().forEach(s => s.destroy());
    theirs.force_exit();
    known.delete('other@test');
    global.settings.set_strv('favorite-apps', pinned);
    await t.closeAll();
});
