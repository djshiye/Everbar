// SPDX-License-Identifier: GPL-2.0-or-later
// How the bar itself looks. With the default settings that is stylesheet.css alone, so a theme (Everglass)
// can restyle it like any part of GNOME. What a person sets by hand is painted by a sheet behind the bar's
// things; the opacity can follow the windows near the bar.
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Scope} from '../shared/scope.js';
import * as Color from './color.js';
import {isVertical} from './layout.js';
import {setClasses} from './styleClass.js';

export const STYLE_KEYS = [
    'global-border-radius', 'highlight-roundness-apps', 'highlight-roundness-status',
    'highlight-appicon-hover', 'focus-highlight',
    'trans-use-custom-bg', 'trans-bg-color', 'trans-use-custom-opacity', 'trans-panel-opacity',
    'trans-use-dynamic-opacity', 'trans-dynamic-behavior', 'trans-dynamic-distance', 'trans-dynamic-anim-target',
    'trans-use-custom-gradient', 'trans-gradient-top-color', 'trans-gradient-top-opacity',
    'trans-gradient-bottom-color', 'trans-gradient-bottom-opacity', 'trans-use-border', 'trans-border-width',
    'trans-border-use-custom-color', 'trans-border-custom-color',
];
const RADIUS = 4, ROUNDEST = 5;   // px for each step of the "round corners" setting
const PILL = 6;   // the last step for the highlights
const INNER = {TOP: 'bottom', BOTTOM: 'top', LEFT: 'right', RIGHT: 'left'};
const OPACITY = 0.86;
const DARK = {r: 24, g: 25, b: 29, a: 1}, LIGHT = {r: 250, g: 250, b: 251, a: 1};
// GNOME's own, for a bar that needs the text of the other style. stylesheet.css has the same.
const DARK_TEXT = {r: 34, g: 34, b: 38, a: 1}, LIGHT_TEXT = {r: 255, g: 255, b: 255, a: 1};

/** The ground without a colour of its own: dark under light text, and the other way round. */
export const groundFor = darkText => (darkText ? LIGHT : DARK);

const isDark = color => Color.brightness(color) < 0.5;
const fromClutter = ({red, green, blue, alpha}) => ({r: red, g: green, b: blue, a: alpha / 255});
const isOurs = name => /^(everbar|on-light$|hover-on$|focus-on$)/.test(name);

/** The colour the theme gives the buttons on GNOME's bar right now, whatever we have made of them. */
function themeText(panel) {
    const context = St.ThemeContext.get_for_stage(global.stage);
    const names = (panel.style_class ?? '').split(' ').filter(name => !isOurs(name)).join(' ');
    const node = (parent, id, classes, states) =>
        St.ThemeNode.new(context, parent, null, St.Widget.$gtype, id, classes, states, '');
    const bar = node(panel.get_parent().get_theme_node(), 'panel', names, panel.pseudo_class ?? '');
    return fromClutter(node(bar, '', 'panel-button', '').get_foreground_color());
}

export class BarStyle {
    constructor(view) {
        this.view = view;
        this.scope = new Scope();
        this._sheet = null;
        this.alpha = 1;
        this._near = false;
        view.options.watch(this.scope, STYLE_KEYS, this.scope.beforeRedraw(() => this.update()));
        this.scope.connect(view.panel, 'style-changed', () => this._readTheme());
        this.scope.connect(St.Settings.get(), 'notify::color-scheme', () => this.update());
        this.scope.connect(Main.overview, 'showing', () => this._setAlpha(), 'hiding', () => this._setAlpha());
    }

    /** Another theme or style, or the overview, where GNOME has light text in both styles. */
    _readTheme() {
        const {panel} = this.view;
        if (!panel.get_stage())
            return;
        const text = themeText(panel);
        if (Color.css(text) === (this._themeText && Color.css(this._themeText)))
            return;
        this._themeText = text;
        if (this._sheet)
            this._paint();
        this._setText();
    }

    /**
     * The text on the bar is the theme's, unless it couldn't be read on a colour of the person's own. Dark text turns
     * the marks, the highlights and the bar itself (`on-light`) round with it.
     */
    _setText() {
        const {panel, taskbar, showApps} = this.view;
        if (!this._themeText)
            return;
        const theirs = isDark(this._themeText);
        // Behind the bar: a wallpaper nobody knows, or the overview, which fits the theme's text.
        const behind = !Main.overview.visibleTarget ? 0.5 : theirs ? 0.85 : 0.15;
        const dark = this._sheet ? Color.needsDarkText(theirs, this._colors(this.wantedAlpha), behind) : theirs;
        const turned = dark !== theirs;
        setClasses(panel, {
            'on-light': dark, 'everbar-own-text': turned,
            'everbar-dark-text': turned && dark, 'everbar-light-text': turned && !dark,
        });
        // What is ours has the colour of the bar, and that isn't always the one of GNOME's buttons on it.
        const text = Color.css(turned ? dark ? DARK_TEXT : LIGHT_TEXT : this._themeText);
        const css = text === Color.css(fromClutter(panel.get_theme_node().get_foreground_color())) ? null : `color: ${text};`;
        for (const own of [taskbar, showApps]) {
            if (own && own.get_style() !== css)
                own.set_style(css);
        }
        if (dark === this.light)
            return;
        this.light = dark;
        if (this._sheet)
            this._paint();      // the line around the bar
        taskbar?.restyle();
    }

    get _custom() {
        const o = this.view.options;
        return ['trans-use-custom-bg', 'trans-use-custom-opacity', 'trans-use-dynamic-opacity',
            'trans-use-custom-gradient', 'trans-use-border'].some(k => o.get(k));
    }

    /** The bar's style classes for these settings, {name: on}. */
    get classes() {
        const {view} = this, o = view.options;
        const radius = o.get('global-border-radius');
        const classes = {
            'hover-on': o.get('highlight-appicon-hover'),
            'focus-on': o.get('focus-highlight'),
            'everbar-custom': this._custom,
            'everbar-floating': radius || view.length !== 100 || o.get('panel-side-margins') || o.get('panel-top-bottom-margins'),
        };
        for (let step = 1; step <= ROUNDEST; step++)
            classes[`everbar-round-${step}`] = step === radius;
        for (const part of ['apps', 'status']) {
            for (let step = 0; step <= PILL; step++)
                classes[`everbar-${part}-${step}`] = step === o.get(`highlight-roundness-${part}`);
        }
        return classes;
    }

    update() {
        const {view} = this;
        setClasses(view.panel, this.classes);
        this._watchWindows();
        this._readTheme();
        if (!this._custom) {
            this._sheet?.destroy();
            this._sheet = null;
            this._setText();
            return;
        }
        if (!this._sheet) {
            this._sheet = new St.Widget({name: 'everbar-background', reactive: false});
            this._sheet.connect('destroy', () => (this._sheet = null));
            view.panel.insert_child_at_index(this._sheet, 0);
        }
        this._paint();
        this._setAlpha(false);
    }

    _paint() {
        const o = this.view.options;
        const {edge, length} = this.view;
        this._base = (o.get('trans-use-custom-bg') && Color.parse(o.get('trans-bg-color'))) ||
            groundFor(Boolean(this._themeText) && isDark(this._themeText));
        const css = [`border-radius: ${o.get('global-border-radius') * RADIUS}px`];
        if (o.get('trans-use-border')) {
            const color = (o.get('trans-border-use-custom-color') && Color.safe(o.get('trans-border-custom-color'))) ||
                (this.light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)');
            const width = o.get('trans-border-width');
            const floating = o.get('panel-top-bottom-margins') > 0 || o.get('global-border-radius') > 0 && length !== 100;
            css.push(floating ? `border: ${width}px solid ${color}` : `border-${INNER[edge]}: ${width}px solid ${color}`);
        }
        this._css = css;
        this._apply(this.alpha);
    }

    /** What is painted at this opacity: one colour, or the ends of the gradient that lies over it. */
    _colors(alpha) {
        const o = this.view.options;
        const ground = Color.withAlpha(this._base, alpha);
        if (!o.get('trans-use-custom-gradient'))
            return [ground];
        // St paints one background, so the two are mixed.
        return ['top', 'bottom'].map(end => Color.over(Color.withAlpha(
            Color.parse(o.get(`trans-gradient-${end}-color`)) ?? {r: 0, g: 0, b: 0}, o.get(`trans-gradient-${end}-opacity`)), ground));
    }

    _apply(alpha) {
        if (!this._sheet || !this._css)
            return;
        const [first, last] = this._colors(alpha).map(Color.css);
        this._sheet.set_style([...this._css, ...last ? [
            `background-gradient-direction: ${isVertical(this.view.edge) ? 'horizontal' : 'vertical'}`,
            `background-gradient-start: ${first}`, `background-gradient-end: ${last}`,
        ] : [`background-color: ${first}`]].join('; '));
    }

    /** The opacity the settings ask for right now. */
    get wantedAlpha() {
        const o = this.view.options;
        const still = o.get('trans-use-custom-opacity') ? o.get('trans-panel-opacity') : OPACITY;
        if (!o.get('trans-use-dynamic-opacity') || Main.overview.visibleTarget)
            return still;
        return this._near ? o.get('trans-dynamic-anim-target') : still;
    }

    _setAlpha(animate = true) {
        this._setText();
        if (!this._sheet)
            return;
        const target = this.wantedAlpha;
        const from = this.alpha;
        this._fade?.stop();
        this._fade = null;
        const duration = this.view.options.get('trans-dynamic-anim-time');
        if (!animate || Math.abs(from - target) < 0.004 || !duration || !St.Settings.get().enable_animations) {
            this.alpha = target;
            this._apply(target);
            return;
        }
        const fade = new Clutter.Timeline({actor: this._sheet, duration, progress_mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD});
        fade.connect('new-frame', () => {
            this.alpha = from + (target - from) * fade.get_progress();
            this._apply(this.alpha);
        });
        this._fade = fade;
        fade.start();
    }

    _watchWindows() {
        const {view} = this;
        const o = view.options;
        const want = o.get('trans-use-dynamic-opacity');
        this._watch?.stop();
        this._watch = null;
        if (want) {
            this._watch = view.bar.windows.watch({
                monitor: view.screen.index,
                rect: () => view.rect,
                mode: o.get('trans-dynamic-behavior'),
                distance: o.get('trans-dynamic-distance') * view.scale,
                changed: near => {
                    this._near = near;
                    this._setAlpha();
                },
            });
            this._near = this._watch.near;
        }
    }

    placed() {
        this._watch?.check();
    }

    allocate(width, height) {
        this._sheet?.allocate(new Clutter.ActorBox({x1: 0, y1: 0, x2: width, y2: height}));
    }

    destroy() {
        this._fade?.stop();
        this._watch?.stop();
        this.scope.dispose();
        this._sheet?.destroy();
        this._sheet = null;
        setClasses(this.view.panel, Object.fromEntries(['on-light', 'everbar-own-text', 'everbar-dark-text', 'everbar-light-text',
            ...Object.keys(this.classes)].map(name => [name, false])));
    }
}
