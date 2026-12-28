import QtQml
import QtQml.Models

// Non-visual QML: property bindings, signals, handlers, JavaScript functions and a ListModel.
QtObject {
    id: root

    property int base: 3
    readonly property int doubled: base * 2
    property int sum: add(2, 3)
    property int changeCount: 0
    property int lastValue: -1
    property ListModel items: ListModel {
        ListElement { name: "first" }
        ListElement { name: "second" }
    }
    readonly property int itemCount: items.count

    signal valueChanged(int value)

    onBaseChanged: {
        root.changeCount += 1
        root.valueChanged(root.base)
        root.items.append({ name: "base-" + root.base })
    }

    onValueChanged: (value) => {
        root.lastValue = value
    }

    function add(a, b) {
        return a + b
    }
}
