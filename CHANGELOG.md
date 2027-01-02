# Changelog

What changed in each version of Everbar, in words for the people who use it. Versions are `MAJOR.MINOR.PATCH`,
newest first.

## [1.0.6] - 2027-01-02

One round through all of Everbar, for what didn't work or look the same everywhere.

**On the bar**

- In a bar colour of your own, the text and icons stay readable: dark on a light bar, light on a dark one. The same goes
  for window previews with an opacity of your own.
- Every part of the bar has a menu now, Show Desktop too, and there are three ways to ask for it: a right-click, a
  finger that stays, and the Menu key. The menus of the bar and of Show Apps end alike.
- Scrolling over Show Apps, Show Desktop and the clock does what it does on the rest of the bar.
- Show Apps lights up as the apps do, in the colours you chose. Your corners and the space between its picture and the
  bar's edges count for it too.
- With several screens, the clock and the status icons are the same on each. They take that bar's colours and the icon
  size you chose, light up where you point at them, and the wheel over the volume icon changes the volume. The pointer
  and the arrow keys go from one open menu to the next. "Same layout on every screen" goes for a new screen as well.
- On a bar at the side, the dots for your workspaces stand below each other. Before, they spilled over onto the wallpaper.
  The clock there is as large on a scaled screen as on any other, and fits at once when you choose larger text.
- With GNOME's top bar kept, its own menus open right below it again, and the system menu is the last one there.
- A clock or icon from another extension looks the same on every bar, also on one at the side.
- On the lock screen the dots for your workspaces no longer show up in the corner.
- The number keys switch windows when a click is set to "Previews or minimise". Before, they stopped at the first one.
- Numbers on the icons set to "Always" are there at once, and right on every screen.
- Closing an app's windows while the overview is open leaves it open, so you can go on. What opens a window from a menu
  on the bar leaves it, so you see that window.
- A file held over Activities opens the overview, as it does over Show Apps.
- The short app menu has "New Window" for an app that isn't open.
- A screen reader hears the name of the window where a button stands for one.

**In the settings**

- What makes the bar hide is one choice now, instead of two switches that got in each other's way.
- A row that would change nothing right now is grey or not there: what needs several screens, for one. While only the
  main screen has a bar, what you set up for the other screens stays as it is.
- "Your own title style" for previews does nothing until you switch it on. From Dash to Panel it comes over switched on.
- The settings of a part open on its page, and a settings window that is open already comes to the front. Before, nothing
  happened then.
- While the bar is switched off, its pages say so and offer to switch it on.
- Everything has one name: "Show Apps", "Show Desktop", "Quick Settings", "status icons".

## [1.0.5] - 2026-12-29

- With the bar at the bottom, the calendar, the extension menu and the menus of other extensions open as close to it as
  the system menu does. GNOME left a wide gap below them, meant for menus that hang from the top.
- A tall menu keeps the same small distance from the top of the screen.

## [1.0.4] - 2026-12-27

- New on the Look page: choose how round the highlights on the bar are, from square to pill. The apps have their own
  setting, and the clock and system icons have theirs. Both apply at once.
- The highlights behind the clock and the system icons are pills now. "Automatic" brings the old corners back, and the
  clock goes with "Corner roundness" then, as the other items do. Before, it always kept the same corners.
- Everbar does less work while you move a window, and makes the extension menu only when you first open it.

## [1.0.3] - 2026-12-27

- The marks under an app show the right number of windows, in the right colour, as soon as a window opens or closes.
  In 1.0.2 they stayed as they were until you pointed at the app.
- Minimised windows fly to their app's button, also when the buttons beside it have just come or gone.
- An app that asked for your attention stops standing out once you have looked at it. Some older apps went on.

## [1.0.2] - 2026-12-26

- Everbar does less work: when you switch windows, point at apps, open and close windows, and while a window keeps
  changing its title, as terminals and music players do.
- It starts in smaller steps, so nothing else has to wait as long, and leaves out the parts you have switched off.
- For themes: `focused`, `urgent`, `running` and `pinned` are now style classes of `.everbar-tile`, not of
  `.everbar-task`.

## [1.0.1] - 2026-12-26

- Coming from Dash to Panel, see-through window previews stay see-through. The amount came over, but the switch that
  turns it on did not. With Everglass they were right already.

## [1.0.0] - 2026-12-26

The first release: one bar for your apps, windows and system menus on GNOME 51, written from scratch. It comes in
eight parts, and each one has its own switch.

**On from the start**

- **The bar:** any edge of the screen, on one screen or all of them, with its own size, length and order on each. Live
  window previews, badges and progress on the icons, number keys, and hiding when you don't need it.
- **Desktop tweaks:** show, hide or move parts of GNOME.
- **Window memory:** windows open at the size and place you left them.
- **Extension menu:** turn your GNOME extensions on and off from the bar.
- **Window snapping:** drag a window into a corner, or hold Ctrl while you drag to drop it into a zone.

**Off until you turn them on**

- **Keep awake:** a switch in Quick Settings that keeps the screen on.
- **System monitor:** processor, memory, temperature and network on the bar.
- **Desktop icons:** the files in your Desktop folder, on the desktop.

**Moving in**

- Everbar takes over from Dash to Panel, Just Perfection, Deja Window and Extension List. The first time it runs, it
  brings their settings over. It only reads them, so they stay as they were.
- `everbar-enable` turns Everbar on and those extensions off. `everbar-enable --remove` puts everything back.
- It works together with Everglass 2.0.1 and Spawn 1.10.1, or newer.

**Not tried yet:** a real touchscreen.

[1.0.6]: https://github.com/djshiye/Everbar/releases/tag/v1.0.6
[1.0.5]: https://github.com/djshiye/Everbar/releases/tag/v1.0.5
[1.0.4]: https://github.com/djshiye/Everbar/releases/tag/v1.0.4
[1.0.3]: https://github.com/djshiye/Everbar/releases/tag/v1.0.3
[1.0.2]: https://github.com/djshiye/Everbar/releases/tag/v1.0.2
[1.0.1]: https://github.com/djshiye/Everbar/releases/tag/v1.0.1
[1.0.0]: https://github.com/djshiye/Everbar/releases/tag/v1.0.0
