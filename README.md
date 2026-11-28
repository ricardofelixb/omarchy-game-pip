# Game PiP

An Omarchy shell plugin that keeps an eye on your Steam game. When a game is running and you switch to another workspace, a small live picture of it appears, bottom-right by default. When the game's workspace is visible again, the picture goes away. Click it to focus the game, which also takes you to its workspace.

![Game PiP showing a live picture of the game in the bottom-right corner of another workspace](preview.png)

There is no bar icon, no settings and nothing to set up.

## Install

```bash
omarchy plugin add https://github.com/ricardofelixb/omarchy-game-pip --enable
omarchy restart shell
```

Services mount when the shell starts, so restart it once after enabling.

## Remove

```bash
omarchy plugin remove ricardofelixb.game-pip
```

It asks for confirmation (pass `--yes` to skip it) and unloads the plugin from the running shell, so no restart is needed. The remembered position and size stay in `~/.local/state/omarchy-game-pip/`. Delete that folder to remove them too:

```bash
rm -rf "${XDG_STATE_HOME:-$HOME/.local/state}/omarchy-game-pip"
```

## How it works

- A window counts as a game when its class matches `steam_app_<number>`, Hyprland reports its content type as `game`, or its process was launched by Steam (a nonzero `SteamAppId` or `SteamGameId` in `/proc/<pid>/environ`, which catches native games such as CS2). The Steam client's own windows are ignored. Each process is checked once. With several games, the most recently focused one is shown.
- The picture shows only when the game's workspace is not displayed on any monitor (a special workspace counts when it is currently shown).
- The live capture runs only while the picture is on screen, so nothing streams in the background.
- The picture starts at 22% of the screen width, matches the game's aspect ratio and sits on the focused monitor. Its surface covers the monitor so dragging never reconfigures it, but its input region is only the picture, so it never blocks clicks elsewhere.
- Drag it with the left mouse button to move it anywhere on the screen. A click that moves less than about 6 pixels still focuses the game.
- Resize it by dragging the small handle that appears on hover at the corner nearest the screen centre, or by scrolling over it (about 10% per step). The aspect ratio is kept and the width stays between 12% and 60% of the screen width. It always stays fully on screen.
- Position and size are remembered across shell restarts and game launches in `~/.local/state/omarchy-game-pip/state.json` (honoring `XDG_STATE_HOME`), stored as fractions of the screen so they survive a resolution change. A missing or invalid file falls back to the bottom-right default. Delete the file to reset.

## Limits

- View-only: clicks focus the game, nothing is passed through to it.
- Some games lower their frame rate or pause rendering when they are not focused or visible, so the picture can look choppy or frozen. That is the game's behavior, not the plugin's.
- Hyprland must be configured in Lua (the plugin dispatches `hl.dsp.*` calls).

## Development

```bash
node --test test/
omarchy plugin validate .
```

The selection, visibility, placement and clamping rules live in `Model.js` as pure functions; `Service.qml` wires them to Hyprland and `PipWindow.qml` draws the picture.

## License

MIT
