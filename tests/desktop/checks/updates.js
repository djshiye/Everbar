// The bar shows what changes, although nobody touches it: marks and their colours, where windows minimise to, and
// that an app has got the attention it asked for.
t.checks(async check => {
    const {St} = imports.gi;
    await t.closeAll();
    await t.move(960, 300);
    const keys = ['dot-style-focused', 'dot-style-unfocused', 'dot-color-override', 'dot-color-1', 'dot-color-2', 'dot-color-dominant'];
    const settle = () => t.wait(500);
    // What was drawn last: how many windows, and the colour.
    const watch = button => {
        const marks = button._marks, draw = marks._draw;
        const seen = {};
        marks._draw = function (cr) {
            const {r, g, b} = this._look().focused;
            Object.assign(seen, {windows: this._windows, color: [r, g, b]});
            return draw.call(this, cr);
        };
        return seen;
    };

    // ---- marks
    t.set('dot-color-override', true);
    t.set('dot-color-1', '#ff0000');
    t.set('dot-color-2', '#00ff00');
    await t.open('Two', 'other');
    await t.open('One', 'a');
    await settle();
    const seen = watch(t.app('One'));
    t.app('One')._marks.queue_repaint();
    await settle();
    check('one window, its colour', [seen.windows, seen.color], [1, [255, 0, 0]]);
    await t.open('One', 'b');
    await settle();
    check('a second one, and the colour for two', [seen.windows, seen.color], [2, [0, 255, 0]]);
    t.window('b').delete(global.get_current_time());
    await t.until(() => !t.window('b'));
    await settle();
    check('and one again', [seen.windows, seen.color], [1, [255, 0, 0]]);
    t.reset('dot-color-override');
    await settle();
    const theme = seen.color;
    t.set('dot-color-dominant', true);
    await settle();
    const {_dominant: {r, g, b}} = t.app('One')._marks;
    check('the icon’s colour as soon as it is wanted', [seen.color, seen.color.join() !== theme.join()], [[r, g, b], true]);
    t.reset('dot-color-dominant');
    await settle();
    check('and the theme’s again', seen.color, theme);
    keys.forEach(t.reset);
    await t.closeAll();

    // ---- where windows minimise to
    St.Settings.get().uninhibit_animations();
    try {
        await t.open('One', 'left');
        await t.open('Three', 'next');
        await t.open('Two', 'stays');
        await settle();
        const pinned = global.settings.get_strv('favorite-apps');
        global.settings.set_strv('favorite-apps', ['org.gnome.Nautilus.desktop']);
        await t.wait(800);
        const at = () => {
            const [ok, rect] = t.window('stays').get_icon_geometry();
            return ok ? rect.x : null;
        };
        const before = at();
        check('at its button', before, t.app('Two').iconRect.x);
        t.window('left').delete(global.get_current_time());
        t.window('next').delete(global.get_current_time());
        await t.until(() => !t.window('left') && !t.window('next'));
        await t.wait(800);
        check('also when others have gone and it has moved', [at(), at() < before], [t.app('Two').iconRect.x, true]);
        await t.open('One', 'again');
        global.settings.set_strv('favorite-apps', pinned);
        await t.wait(800);
        check('or have come', at(), t.app('Two').iconRect.x);
    } finally {
        St.Settings.get().inhibit_animations();
    }
    await t.closeAll();

    // ---- an app that goes on asking, as some X11 apps do. A stand-in, as Wayland windows can't.
    await t.open('One', 'asks');
    await t.open('Two', 'front');
    const button = t.app('One'), window = t.window('asks');
    const ask = on => {
        Object.defineProperty(window, 'urgent', {value: on, configurable: true});
        window.notify('urgent');
    };
    const isUrgent = () => [button.urgent, button._tile.has_style_class_name('urgent')];
    ask(true);
    await settle();
    check('it asks', isUrgent(), [true, true]);
    window.activate(global.get_current_time());
    await settle();
    check('in front, it no longer does', isUrgent(), [false, false]);
    t.window('front').activate(global.get_current_time());
    await settle();
    check('nor afterwards, as it was seen', isUrgent(), [false, false]);
    ask(false);
    await settle();
    ask(true);
    await settle();
    check('until it asks again', isUrgent(), [true, true]);
    delete window.urgent;
    await t.closeAll();
});
