import QtQuick
import QtQuick.Effects
import Quickshell
import Quickshell.Hyprland
import Quickshell.Wayland
import qs.Commons
import qs.Ui
import "Model.js" as Model

// The PiP surface: exactly as big as the picture, so it never covers anything
// else. It stays mapped through the fade-out and capture runs only while mapped.
PanelWindow {
  id: window

  property bool shown: false
  property var toplevel: null
  property var client: null
  property string fallbackTitle: ""

  signal activated()

  readonly property bool mapped: shown || card.opacity > 0
  readonly property var pip: screen
    ? Model.pipSize(screen.width, screen.height, client ? client.size : null)
    : { width: 1, height: 1 }
  readonly property string appId: client ? String(client.class || client.initialClass || "") : ""
  readonly property string title: client && client.title ? String(client.title) : fallbackTitle
  readonly property var desktopEntry: appId ? (DesktopEntries.byId(appId) || DesktopEntries.heuristicLookup(appId)) : null
  readonly property string iconSource: desktopEntry && desktopEntry.icon ? Quickshell.iconPath(desktopEntry.icon, true) : ""
  readonly property int border: Math.max(1, Style.normalBorderWidth)

  visible: mapped
  color: "transparent"
  anchors { right: true; bottom: true }
  margins { right: Style.gapsOut + reserved(2); bottom: Style.gapsOut + reserved(3) }
  implicitWidth: pip.width
  implicitHeight: pip.height
  exclusionMode: ExclusionMode.Ignore
  WlrLayershell.namespace: "game-pip"
  WlrLayershell.layer: WlrLayer.Overlay
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.None

  // Hyprland's struts on this screen ([left, top, right, bottom]), so the PiP
  // clears a bar docked at the bottom or right.
  function reserved(side) {
    var monitors = Hyprland.monitors ? Hyprland.monitors.values : []
    for (var i = 0; i < monitors.length; i++) {
      var ipc = monitors[i] ? monitors[i].lastIpcObject : null
      if (ipc && screen && ipc.name === screen.name && ipc.reserved) return ipc.reserved[side] || 0
    }
    return 0
  }

  BorderSurface {
    id: card
    anchors.fill: parent
    radius: Style.cornerRadius
    color: Color.background
    borderSpec: Border.flat(Util.alpha(Color.menu.border, 0.6), window.border)
    opacity: window.shown ? 1 : 0
    scale: window.shown ? 1 : 0.97

    Behavior on opacity {
      NumberAnimation { duration: Style.duration(window.shown ? 180 : 120); easing.type: Easing.OutCubic }
    }
    Behavior on scale {
      NumberAnimation {
        duration: Style.duration(window.shown ? 180 : 120)
        easing.type: Easing.Bezier
        easing.bezierCurve: Style.easeOut
      }
    }

    Item {
      anchors.fill: parent
      anchors.margins: window.border
      layer.enabled: true
      layer.effect: MultiEffect {
        maskEnabled: true
        maskSource: mask
      }

      ScreencopyView {
        id: capture
        anchors.centerIn: parent
        // Aspect-fit to the real frame: the window can resize after the PiP did.
        readonly property bool sized: hasContent && sourceSize.width > 0 && sourceSize.height > 0
        width: sized ? Math.min(parent.width, parent.height * sourceSize.width / sourceSize.height) : parent.width
        height: sized ? Math.min(parent.height, parent.width * sourceSize.height / sourceSize.width) : parent.height
        captureSource: window.mapped && window.toplevel ? window.toplevel.wayland : null
        live: window.mapped
        paintCursor: false
      }

      Column {
        anchors.centerIn: parent
        width: parent.width - Style.spacing.md * 2
        spacing: Style.spacing.sm
        visible: !capture.hasContent

        Image {
          visible: source !== ""
          anchors.horizontalCenter: parent.horizontalCenter
          width: Math.min(card.width, card.height) * 0.34
          height: width
          source: window.iconSource
          fillMode: Image.PreserveAspectFit
          asynchronous: true
        }

        Text {
          width: parent.width
          text: window.title
          textFormat: Text.PlainText
          color: Color.menu.text
          font.family: Style.font.menuFamily
          font.pixelSize: Style.font.bodySmall
          horizontalAlignment: Text.AlignHCenter
          elide: Text.ElideRight
        }
      }
    }

    Rectangle {
      id: mask
      anchors.fill: parent
      anchors.margins: window.border
      visible: false
      layer.enabled: true
      radius: Math.max(0, Style.cornerRadius - window.border)
      color: "black"
    }

    HoverHandler { cursorShape: Qt.PointingHandCursor }
    TapHandler {
      acceptedButtons: Qt.LeftButton
      onTapped: window.activated()
    }
  }
}
