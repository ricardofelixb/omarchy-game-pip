.pragma library

// Pure helpers for the Game PiP service. They take the plain objects Hyprland
// reports (`hyprctl clients -j` / `monitors -j`) so they can be tested without
// a compositor.

var STEAM_CLASS = /^steam_app_\d+$/
var ADDRESS = /^(0x)?[0-9a-fA-F]+$/
var WIDTH_FRACTION = 0.22
var MAX_HEIGHT_FRACTION = 0.4

function windowClass(client) {
  return String((client && (client.class || client.initialClass)) || "")
}

function isGame(client) {
  if (!client || client.mapped === false) return false
  return STEAM_CLASS.test(windowClass(client)) || client.contentType === "game"
}

// The most recently focused game: Hyprland numbers focus history from 0.
function pickGame(clients) {
  var best = null
  var list = clients || []
  for (var i = 0; i < list.length; i++) {
    if (!isGame(list[i])) continue
    if (!best || list[i].focusHistoryID < best.focusHistoryID) best = list[i]
  }
  return best
}

// Visible means some monitor shows its workspace, or the special workspace it
// sits on. Only then does the player already see the game.
function isOnScreen(game, monitors) {
  var id = game && game.workspace ? game.workspace.id : null
  if (id === null || id === undefined) return true
  for (var i = 0; i < (monitors || []).length; i++) {
    var active = monitors[i].activeWorkspace
    var special = monitors[i].specialWorkspace
    if (active && active.id === id) return true
    if (special && special.id !== 0 && special.id === id) return true
  }
  return false
}

function shouldShow(game, monitors) {
  return !!game && !isOnScreen(game, monitors)
}

// 22% of the screen width, in the game's aspect (16:9 until known), and never
// taller than 40% of the screen.
function pipSize(screenWidth, screenHeight, gameSize) {
  var aspect = gameSize && gameSize[0] > 0 && gameSize[1] > 0 ? gameSize[0] / gameSize[1] : 16 / 9
  var width = screenWidth * WIDTH_FRACTION
  var height = width / aspect
  var maxHeight = screenHeight * MAX_HEIGHT_FRACTION
  if (height > maxHeight) {
    height = maxHeight
    width = height * aspect
  }
  return { width: Math.round(width), height: Math.round(height) }
}

// Hyprland here runs a Lua config, so dispatches use the hl.dsp form. The
// address is checked first because it ends up inside Lua source.
function focusCommand(address) {
  var value = String(address || "")
  if (!ADDRESS.test(value)) return ""
  if (value.indexOf("0x") !== 0) value = "0x" + value
  return 'hl.dsp.focus({ window = "address:' + value + '" })'
}
