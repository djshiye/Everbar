// SPDX-License-Identifier: GPL-2.0-or-later
// The look of the titles in the previews has a switch of its own. Dash to Panel, and Everbar before 1.0.6, used that
// look without asking the switch: whoever chose one then keeps it. No GNOME imports.

// Not the title's colour: a theme may have written that one.
const LOOK = ['window-preview-title-font-size', 'window-preview-title-font-weight', 'window-preview-use-custom-icon-size'];
const SWITCH = 'window-preview-manual-styling';
const DONE = 'bar/title-style';     // among the settings that have been brought over

/** For settings from back then: a look that was chosen is used. */
export function useChosenStyle(settings) {
    const isChosen = key => settings.get_user_value(key) !== null;
    if (LOOK.some(isChosen) && !isChosen(SWITCH))
        settings.set_boolean(SWITCH, true);
}

/** Once, ever: after that the switch is the person's, also to reset. */
export function keepTitleStyle(settings) {
    const done = settings.get_strv('imported');
    if (done.includes(DONE))
        return;
    useChosenStyle(settings);
    settings.set_strv('imported', [...done, DONE]);
}
