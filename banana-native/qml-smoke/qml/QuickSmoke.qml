pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Layouts

// Visual QML: a RowLayout of three cells that fill the width equally, plus a click signal.
Item {
    id: root

    width: 320
    height: 120
    property int gap: 8
    property string lastActivated: ""

    signal activated(string name)

    onActivated: (name) => {
        root.lastActivated = name
    }

    RowLayout {
        anchors.fill: parent
        anchors.margins: root.gap
        spacing: root.gap

        Repeater {
            model: ["one", "two", "three"]

            Rectangle {
                id: cell

                required property string modelData
                required property int index

                objectName: "cell" + cell.index
                Layout.fillWidth: true
                Layout.fillHeight: true
                color: "#2b2d3a"
                radius: 6

                Text {
                    anchors.centerIn: parent
                    text: cell.modelData
                    color: "white"
                }

                MouseArea {
                    anchors.fill: parent
                    onClicked: root.activated(cell.modelData)
                }
            }
        }
    }
}
