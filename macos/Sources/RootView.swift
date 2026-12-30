import AppKit
import Combine
import SwiftUI

struct RootView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        ZStack(alignment: .bottom) {
            content
            if !model.showPairingSheet && !model.showBridgeSheet {
                ToastOverlay()
            }
        }
        .background(Theme.obsidian)
        .navigationTitle("Obtura")
        .toolbar { toolbarContent }
        .sheet(isPresented: $model.showPairingSheet) {
            PairingSheet()
                .environmentObject(model)
        }
        .sheet(isPresented: $model.showBridgeSheet) {
            BridgeSheet()
                .environmentObject(model)
        }
        .task { await model.bootstrap() }
        .onChange(of: model.searchQuery) { _, _ in model.searchChanged() }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.willTerminateNotification)) { _ in
            model.shutdown()
        }
    }

    @ViewBuilder private var content: some View {
        if model.serverReady {
            HSplitView {
                SidebarView()
                    .frame(minWidth: 228, idealWidth: 246, maxWidth: 300)
                LightTableView()
                    .frame(minWidth: 420, idealWidth: 720, maxWidth: .infinity)
                InspectorView()
                    .frame(minWidth: 388, idealWidth: 436, maxWidth: 560)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let message = model.serverError {
            ServerOfflineView(message: message)
        } else {
            LaunchLoadingView()
        }
    }

    @ToolbarContentBuilder private var toolbarContent: some ToolbarContent {
        ToolbarItem(placement: .navigation) {
            HStack(spacing: 9) {
                Image(nsImage: NSApplication.shared.applicationIconImage)
                    .resizable()
                    .frame(width: 24, height: 24)
                VStack(alignment: .leading, spacing: 0) {
                    Text("OBTURA")
                        .font(.system(size: 12, weight: .heavy))
                        .tracking(1.5)
                        .foregroundStyle(Theme.textPrimary)
                    Text("DARKROOM NATIVO")
                        .font(.system(size: 8, weight: .semibold))
                        .tracking(1.1)
                        .foregroundStyle(Theme.textMuted)
                }
            }
        }
        ToolbarItem(placement: .principal) {
            HStack(spacing: 7) {
                StatusPill(text: model.rustBadge.text, tint: model.rustBadge.tint, showsDot: true)
                StatusPill(
                    text: model.sseOnline ? "SSE · Ativo" : "SSE · Conectando…",
                    tint: model.sseOnline ? Theme.emerald : Theme.amber,
                    showsDot: true
                )
                StatusPill(text: "\(model.captures.count) capturas", tint: Theme.cyan, showsDot: false)
            }
        }
        ToolbarItemGroup(placement: .primaryAction) {
            ObturaButton("Atualizar", systemImage: "arrow.clockwise", kind: .ghost, compact: true) {
                Task { await model.refreshAll() }
            }
            .help("Atualizar biblioteca (⌘R)")

            ObturaButton("Ponte", systemImage: "arrow.triangle.2.circlepath", kind: .secondary, compact: true) {
                model.openBridge()
            }
            .help("Ponte Revela / Google Fotos (⇧⌘B)")

            ObturaButton("Parear", systemImage: "qrcode", kind: .primary, compact: true) {
                model.openPairing()
            }
            .help("Parear Galaxy S24 (⇧⌘P)")
        }
    }
}

struct LaunchLoadingView: View {
    var body: some View {
        ZStack {
            Theme.obsidian.ignoresSafeArea()
            VStack(spacing: 14) {
                Image(nsImage: NSApplication.shared.applicationIconImage)
                    .resizable()
                    .frame(width: 88, height: 88)
                ProgressView()
                    .controlSize(.small)
                    .tint(Theme.amber)
                Text("Conectando ao Companion…")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(Theme.textPrimary)
                Text("127.0.0.1:4600 · Motor RAW Rust")
                    .font(.mono(11))
                    .foregroundStyle(Theme.textMuted)
            }
        }
    }
}

struct ServerOfflineView: View {
    @EnvironmentObject var model: AppModel
    let message: String

    var body: some View {
        ZStack {
            Theme.obsidian.ignoresSafeArea()
            VStack(spacing: 14) {
                Image(systemName: "bolt.horizontal.circle")
                    .font(.system(size: 48, weight: .light))
                    .foregroundStyle(Theme.amber)
                Text("Companion indisponível")
                    .font(.system(size: 20, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Text(message)
                    .font(.system(size: 12.5))
                    .foregroundStyle(Theme.textSecondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: 460)
                ObturaButton("Tentar novamente", systemImage: "arrow.clockwise", kind: .primary) {
                    Task { await model.retryBootstrap() }
                }
                Text("O app usa o Companion em 127.0.0.1:4600 e inicia o servidor Rust embutido automaticamente quando ele não está ativo.")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textMuted)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: 430)
            }
            .padding(32)
        }
    }
}
