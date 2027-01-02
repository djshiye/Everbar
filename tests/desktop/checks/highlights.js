// The highlights of what can be clicked on the bar. Show Apps is one of the apps in every state that a person can
// set, in the settings' colours too; the keyboard shows where it is; Show Desktop is as strong as the others.
t.checks(async check => {
    const {St: S} = imports.gi;
    await t.closeAll();
    await t.move(960, 300);
    const pinned = global.settings.get_strv('favorite-apps');
    global.settings.set_strv('favorite-apps', ['org.test.One.desktop', 'org.test.Two.desktop']);
    t.set('show-window-previews', false);
    await t.wait(300);
    const view = t.view(), {showApps, desktopButton} = view;
    const app = t.app('Two');
    const colour = actor => {
        const {red, green, blue, alpha} = (actor._tile ?? actor).get_theme_node().get_background_color();
        return [red, green, blue, Math.round(alpha / 2.55)];
    };
    const both = async look => {
        const seen = [];
        for (const button of [showApps, app])
            seen.push(await look(button));
        return seen;
    };
    const same = (what, seen, want) => check(`Show Apps and an app, ${what}`, seen, [want, want]);
    const pointedAt = async button => {
        await t.over(button);
        await t.wait(120);
        const seen = colour(button);
        await t.move(960, 300);
        await t.wait(80);
        return seen;
    };
    const pressed = async button => {
        let seen = null;
        await t.carry(t.center(button), [], () => (seen = colour(button)));
        await t.move(960, 300);
        Main.overview.hide();
        await t.closeAll();
        await t.until(() => !Main.overview.visible);
        return seen;
    };
    const withKeys = async button => {
        global.stage.set_key_focus(button);
        await t.wait(120);
        const seen = colour(button);
        global.stage.set_key_focus(null);
        await t.wait(80);
        return seen;
    };
    const NONE = [0, 0, 0, 0], RED = [255, 0, 0, 50], BLUE = [0, 0, 255, 50];

    same('left alone', await both(async b => colour(b)), NONE);
    same('under the pointer', await both(pointedAt), [255, 255, 255, 17]);
    same('pressed', await both(pressed), [255, 255, 255, 24]);
    same('with the keyboard', await both(withKeys), [255, 255, 255, 17]);
    t.set('highlight-appicon-hover-background-color', 'rgba(255,0,0,0.5)');
    t.set('highlight-appicon-pressed-background-color', 'rgba(0,0,255,0.5)');
    await t.wait(100);
    same('in a colour of one\'s own', await both(pointedAt), RED);
    same('pressed in another', await both(pressed), BLUE);
    t.set('highlight-appicon-hover', false);
    await t.wait(100);
    same('without the pointer\'s light', await both(pointedAt), NONE);
    same('where the keyboard still shows', await both(withKeys), [255, 255, 255, 17]);
    for (const key of ['highlight-appicon-hover', 'highlight-appicon-hover-background-color', 'highlight-appicon-pressed-background-color'])
        t.reset(key);
    t.set('highlight-appicon-hover-border-radius', 5);
    await t.wait(100);
    same('with corners of one\'s own', await both(async b => b._tile.get_theme_node().get_border_radius(S.Corner.TOPLEFT)), 5);
    t.reset('highlight-appicon-hover-border-radius');

    await t.over(desktopButton);
    await t.wait(300);
    check('Show Desktop is as strong under the pointer', colour(desktopButton), [255, 255, 255, 17]);
    await t.move(960, 300);

    // ---- in use -----------------------------------------------------------
    const inUse = async () => {
        Main.overview.showApps();
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
        await t.wait(200);
        const seen = colour(showApps);
        Main.overview.hide();
        await t.until(() => !Main.overview.visible);
        await t.wait(100);
        return seen;
    };
    const opened = async () => {
        await t.open('Two', 'a');
        await t.wait(200);
        const seen = colour(app);
        await t.closeAll();
        return seen;
    };
    const lit = async () => [await inUse(), await opened()];
    same('in use', await lit(), [255, 255, 255, 10]);
    t.set('focus-highlight-color', '#ff0000');
    t.set('focus-highlight-opacity', 50);
    await t.wait(100);
    same('in a colour of one\'s own', await lit(), RED);
    t.set('focus-highlight', false);
    await t.wait(100);
    same('or not lit up', await lit(), NONE);
    for (const key of ['focus-highlight', 'focus-highlight-color', 'focus-highlight-opacity'])
        t.reset(key);

    // ---- size -------------------------------------------------------------
    const sizes = () => [showApps, app].map(b => t.box(b._tile).slice(1));
    for (const [what, key, value] of [
        ['on a usual bar'], ['on a thin bar', 'panel-size', 24], ['on a thick one', 'panel-size', 90],
        ['with room around them', 'panel-top-bottom-padding', 8],
    ]) {
        if (key)
            t.set(key, value);
        await t.wait(400);
        const [one, other] = sizes();
        check(`they are as large ${what}`, one, other);
        if (key)
            t.reset(key);
    }
    await t.wait(400);

    // ---- a picture of one's own -------------------------------------------
    const names = () => showApps._icon.gicon.get_names?.()[0] ?? 'a picture';
    t.set('show-apps-icon-file', '/usr/share/icons/hicolor/index.theme');
    await t.wait(100);
    check('a picture of one\'s own', names(), 'a picture');
    t.set('show-apps-icon-file', '/nowhere/picture.png');
    await t.wait(100);
    check('one that is gone leaves GNOME\'s', [names(), showApps._icon.icon_size], ['view-app-grid-symbolic', 24]);
    t.reset('show-apps-icon-file');
    t.reset('show-window-previews');
    global.settings.set_strv('favorite-apps', pinned);
    await t.closeAll();
});
