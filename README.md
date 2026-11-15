# Game PiP

An Omarchy shell plugin that keeps an eye on your Steam game. When a game is running and you switch to another workspace, a small live picture of it appears in the bottom-right corner. When the game's workspace is visible again, the picture goes away. Click it to focus the game, which also takes you to its workspace.

There is no bar icon, no settings and nothing to set up.

## Install

```bash
omarchy plugin add https://github.com/ricardofelixb/omarchy-game-pip --enable
omarchy restart shell
```

Services mount when the shell starts, so restart it once after enabling.

## How it works

- A window counts as a game when its class matches `steam_app_<number>`, Hyprland reports its content type as `game`, or its process was launched by Steam (a nonzero `SteamAppId` or `SteamGameId` in `/proc/<pid>/environ`, which catches native games such as CS2). The Steam client's own windows are ignored. Each process is checked once. With several games, the most recently focused one is shown.
- The picture shows only when the game's workspace is not displayed on any monitor (a special workspace counts when it is currently shown).
- The live capture runs only while the picture is on screen, so nothing streams in the background.
- The picture is 22% of the screen width, matches the game's aspect ratio and sits on the focused monitor. Its surface is only as large as the picture, so it never blocks clicks elsewhere.

## Limits

- View-only: clicks focus the game, nothing is passed through to it.
- Some games lower their frame rate or pause rendering when they are not focused or visible, so the picture can look choppy or frozen. That is the game's behavior, not the plugin's.
- Hyprland must be configured in Lua (the plugin dispatches `hl.dsp.*` calls).

## Development

```bash
node --test test/
omarchy plugin validate .
```

The selection and visibility rules live in `Model.js` as pure functions; `Service.qml` wires them to Hyprland and `PipWindow.qml` draws the picture.

## License

MIT
