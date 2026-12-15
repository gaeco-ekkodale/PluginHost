# The app menu

The app menu lists the installed apps you hold a licence for, in their groups, each with its icon and
name. Hovering over an app shows its description. **Find an app** narrows the list by name and
description; the arrow keys move, `Enter` opens, `Esc` or a click outside closes the menu. **Last
used** names the three apps opened last in this browser.

An app that does not answer is greyed out and marked *Currently not available*. The menu checks this
when it opens, at most once a minute per app.

If an app you expect is missing, look at the [AppOrchestrator](https://github.com/gaeco-ekkodale/AppOrchestrator):
it installs the apps. When apps are added or removed while you work, the shell says *App catalog
updated* and updates the menu.

## Arranging the apps

**Arrange apps** at the bottom of the menu switches it to arranging, in the same layout. Drag an app
to another place or group; the grip beside a group's name moves the group. Click a group's name to
rename it, **Add group** adds one, the bin deletes an empty one.

- **Save** keeps the arrangement for you, on every device; nobody else's menu changes.
- **Reset to default** drops your arrangement.
- **Save as default for everyone** (members of the group `Admin`) makes the arrangement on screen the
  default for everyone without their own, and drops the admin's own arrangement.

An app added later appears in the group it has in the default arrangement: in your group of that
name if you kept it, otherwise after your own groups.
