// Preserve all pasteboard representations in memory and restore only our own write.
import AppKit

enum PasteError: Error { case snapshot, changed, write, restore }

func paste() throws {
    let png = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
    let board = NSPasteboard.general
    let before = board.changeCount
    guard let items = board.pasteboardItems else { throw PasteError.snapshot }
    let saved = try items.map { item -> NSPasteboardItem in
        let copy = NSPasteboardItem()
        for type in item.types {
            guard let bytes = item.data(forType: type), copy.setData(bytes, forType: type)
            else { throw PasteError.snapshot }
        }
        return copy
    }
    let image = NSPasteboardItem()
    guard image.setData(png, forType: .png),
          image.setString("", forType: NSPasteboard.PasteboardType("org.nspasteboard.TransientType"))
    else { throw PasteError.write }
    guard board.changeCount == before else { throw PasteError.changed }
    let cleared = board.clearContents()
    let wrote = board.writeObjects([image])
    let owned = board.changeCount
    if wrote {
        FileHandle.standardOutput.write(Data("ready\n".utf8))
        _ = readLine()
    }
    if board.changeCount == owned && (wrote || owned == cleared) {
        board.clearContents()
        if !saved.isEmpty && !board.writeObjects(saved) { throw PasteError.restore }
    }
    if !wrote { throw PasteError.write }
}

try paste()
