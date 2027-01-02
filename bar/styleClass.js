// SPDX-License-Identifier: GPL-2.0-or-later
// Style classes on a widget, put on and taken off with as little work for GNOME as can be. No GNOME imports.
export function setClass(widget, name, on) {
    widget[on ? 'add_style_class_name' : 'remove_style_class_name'](name);
}

/** Several at once, {name: on}: GNOME styles the widget and everything in it again once, not for each of them. */
export function setClasses(widget, classes) {
    const before = widget.style_class ?? '';
    const names = new Set(before.split(' ').filter(Boolean));
    for (const [name, on] of Object.entries(classes))
        names[on ? 'add' : 'delete'](name);
    const after = [...names].join(' ');
    if (after !== before)
        widget.style_class = after;
}

/**
 * For something new, before it is on the screen: tells what is the first or the last in its box. St finds out by itself,
 * but a moment later, and then works out the looks of everything inside it again each time.
 */
export function settle(top) {
    const shown = top.get_children().filter(child => child.visible);
    if (top.add_style_pseudo_class) {       // plain actors don't tell theirs
        shown[0]?.add_style_pseudo_class?.('first-child');
        shown.at(-1)?.add_style_pseudo_class?.('last-child');
    }
    shown.forEach(settle);
}
