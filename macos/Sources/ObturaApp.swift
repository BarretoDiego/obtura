import AppKit
import Darwin
import SwiftUI

final class ObturaAppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.appearance = NSAppearance(named: .darkAqua)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }
}

@main
struct ObturaApp: App {
    @NSApplicationDelegateAdaptor(ObturaAppDelegate.self) private var appDelegate
    @StateObject private var model = AppModel()

    init() {
        if CommandLine.arguments.contains("--selftest") {
            exit(Selftest.run())
        }
    }

    var body: some Scene {
        Window("Obtura", id: "main") {
            RootView()
                .environmentObject(model)
                .frame(minWidth: 1180, minHeight: 760)
        }
        .defaultSize(width: 1480, height: 940)
        .windowToolbarStyle(.unified(showsTitle: false))
        .commands {
            ObturaCommands(model: model)
        }
    }
}

struct ObturaCommands: Commands {
    @ObservedObject var model: AppModel

    var body: some Commands {
        CommandGroup(replacing: .newItem) { }
        CommandMenu("Fotografia") {
            Button("Atualizar Biblioteca") {
                Task { await model.refreshAll() }
            }
            .keyboardShortcut("r", modifiers: .command)

            Divider()

            Button("Captura Anterior") { model.selectAdjacent(-1) }
                .keyboardShortcut(.leftArrow, modifiers: [.command, .option])
            Button("Próxima Captura") { model.selectAdjacent(1) }
                .keyboardShortcut(.rightArrow, modifiers: [.command, .option])

            Divider()

            Button("Revelar no Motor RAW Rust") { model.runDevelopNow() }
                .keyboardShortcut("d", modifiers: .command)
            Button("Analisar Foto") { model.runAnalysisNow() }
                .keyboardShortcut("a", modifiers: [.command, .shift])

            Divider()

            Button("Parear Galaxy S24…") { model.openPairing() }
                .keyboardShortcut("p", modifiers: [.command, .shift])
            Button("Ponte Revela / Google Fotos…") { model.openBridge() }
                .keyboardShortcut("b", modifiers: [.command, .shift])
        }
    }
}
