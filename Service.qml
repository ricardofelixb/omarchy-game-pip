import QtQuick
import Quickshell
import Quickshell.Hyprland
import Quickshell.Io
import qs.Commons as Commons
import "Model.js" as Model

// Shows a live picture-in-picture of the running Steam game while its
// workspace is out of sight. Nothing to configure: it mounts with the shell,
// stays unmapped without a game, and only captures while the PiP is on screen.
Item {
  id: root

  // Injected by omarchy-shell (the service loader).
  property var shell: null

  readonly property var hyprClients: {
    var list = []
    var values = Hyprland.toplevels ? Hyprland.toplevels.values : []
    for (var i = 0; i < values.length; i++) {
      var ipc = values[i] ? values[i].lastIpcObject : null
      if (ipc && ipc.address) list.push(ipc)
    }
    return list
  }
  readonly property var hyprMonitors: {
    var list = []
    var values = Hyprland.monitors ? Hyprland.monitors.values : []
    for (var i = 0; i < values.length; i++) {
      if (values[i] && values[i].lastIpcObject) list.push(values[i].lastIpcObject)
    }
    return list
  }

  // pid -> whether Steam launched it, read once per process from its
  // environment (class and contentType miss games like native CS2).
  property var steamPids: ({})
  property var pidsToRead: []

  onHyprClientsChanged: {
    var kept = Model.prune(steamPids, hyprClients)
    if (kept !== steamPids) steamPids = kept
    var next = Model.pidsToCheck(hyprClients, kept)
    if (JSON.stringify(next) !== JSON.stringify(pidsToRead)) pidsToRead = next
  }

  function recordPid(pid, environ) {
    var next = Object.assign({}, steamPids)
    next[pid] = Model.steamLaunched(environ)
    steamPids = next
    pidsToRead = Model.pidsToCheck(hyprClients, next)
  }

  // Where the user left the PiP, as fractions of the screen; null means the
  // bottom-right default. Read once at start and written when a gesture ends.
  property var placement: null
  readonly property string statePath: (Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state")
    + "/omarchy-game-pip/state.json"

  FileView {
    id: store
    path: root.statePath
    printErrors: false
    onLoaded: root.placement = Model.parseState(text())
    onLoadFailed: root.placement = null
  }

  readonly property var game: Model.pickGame(hyprClients, steamPids)
  readonly property bool wanted: Model.shouldShow(game, hyprMonitors)

  // The window keeps the last game while it fades out, after `game` is gone.
  property var lastGame: null
  property var lastToplevel: null
  onGameChanged: {
    if (!game) return
    lastGame = game
    lastToplevel = toplevelFor(game.address)
  }

  readonly property var screenForPip: {
    var name = Hyprland.focusedMonitor ? Hyprland.focusedMonitor.name : ""
    var screens = Quickshell.screens || []
    for (var i = 0; i < screens.length; i++) {
      if (screens[i].name === name) return screens[i]
    }
    return screens.length > 0 ? screens[0] : null
  }

  readonly property var refreshEvents: [
    "openwindow", "closewindow", "movewindow", "movewindowv2", "workspace", "workspacev2",
    "focusedmon", "focusedmonv2", "activespecial", "activespecialv2", "activewindowv2",
    "moveworkspace", "moveworkspacev2", "fullscreen"
  ]

  function toplevelFor(address) {
    var wanted = String(address).replace(/^0x/, "").toLowerCase()
    var values = Hyprland.toplevels ? Hyprland.toplevels.values : []
    for (var i = 0; i < values.length; i++) {
      if (String(values[i].address).replace(/^0x/, "").toLowerCase() === wanted) return values[i]
    }
    return null
  }

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  // /proc/<pid>/environ is NUL-separated; the pid comes from Model.validPid via
  // pidsToCheck, so it is a plain positive integer in a fixed path.
  Instantiator {
    model: root.pidsToRead

    FileView {
      required property int modelData
      path: "/proc/" + modelData + "/environ"
      onLoaded: root.recordPid(modelData, text())
      onLoadFailed: root.recordPid(modelData, "")
    }
  }

  PipWindow {
    screen: root.screenForPip
    shown: root.wanted && root.screenForPip !== null
    toplevel: root.lastToplevel
    client: root.lastGame
    fallbackTitle: strings.t("pip.untitled")
    placement: root.placement
    onPlaced: state => {
      root.placement = state
      store.setText(JSON.stringify(state))
    }
    onActivated: {
      var command = Model.focusCommand(root.lastGame ? root.lastGame.address : "")
      if (command) Hyprland.dispatch(command)
    }
  }

  // Quickshell updates window state on most events but not the focus order or
  // special workspaces, so ask again after the compositor settles.
  Connections {
    target: Hyprland
    function onRawEvent(event) {
      if (root.refreshEvents.indexOf(String(event && event.name ? event.name : "").toLowerCase()) !== -1)
        refresh.restart()
    }
  }

  // A window can set its content type to "game" after it opened, and Hyprland
  // sends no event for that, so look again every few seconds.
  Timer {
    interval: 3000
    running: true
    repeat: true
    onTriggered: Hyprland.refreshToplevels()
  }

  Timer {
    id: refresh
    interval: 100
    onTriggered: {
      Hyprland.refreshToplevels()
      Hyprland.refreshWorkspaces()
      Hyprland.refreshMonitors()
    }
  }

  Component.onCompleted: refresh.start()
}
