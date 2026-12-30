import SwiftUI

struct BridgeSheet: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        VStack(spacing: 0) {
            header
            Hairline()
            ScrollView(.vertical) {
                VStack(alignment: .leading, spacing: 18) {
                    formSection
                    actionsRow
                    if let error = model.bridgeError {
                        Text(error)
                            .font(.system(size: 11.5))
                            .foregroundStyle(Color(hex: 0xFF8A8D))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    auditSection
                }
                .padding(20)
            }
        }
        .frame(width: 680, height: 610)
        .background(Theme.obsidian)
        .preferredColorScheme(.dark)
        .overlay(alignment: .bottom) {
            ToastOverlay().environmentObject(model)
        }
    }

    private var header: some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Ponte Revela Photos & Google Fotos")
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Text("Encaminhe capturas do S24 para o Revela local ou valide o lote em modo dry-run")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            Button {
                model.showBridgeSheet = false
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(Theme.textSecondary)
                    .frame(width: 26, height: 26)
                    .background(Circle().fill(Theme.elevated))
            }
            .buttonStyle(.plain)
            .keyboardShortcut(.cancelAction)
            .help("Fechar")
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 15)
    }

    private var formSection: some View {
        VStack(alignment: .leading, spacing: 13) {
            fieldBlock("MODO DA PONTE") {
                Picker("", selection: $model.bridgeMode) {
                    ForEach(AppModel.bridgeModeOptions) { option in
                        Text(option.title).tag(option.id)
                    }
                }
                .labelsHidden()
                .pickerStyle(.menu)
                .disabled(model.bridgeBusy)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            fieldBlock("PASTA INBOX DO REVELA PHOTOS (VIA OBTURA_REVELA_INBOX_DIR)") {
                Text((model.bridgeStatus?.revelaInboxDir.isEmpty == false) ? (model.bridgeStatus?.revelaInboxDir ?? "") : "Configurado no ambiente do servidor")
                    .font(.mono(11, weight: .regular))
                    .foregroundStyle((model.bridgeStatus?.revelaInboxDir.isEmpty ?? true) ? Theme.textMuted : Theme.textSecondary)
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 7)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .fill(Theme.chassis.opacity(0.75))
                    )
                    .overlay(
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .stroke(Theme.hairline, lineWidth: 1)
                    )
            }
            HStack(alignment: .top, spacing: 12) {
                fieldBlock("REMOTO RCLONE") {
                    textField("gphotos:album/Obtura", text: $model.bridgeRcloneRemote)
                }
                fieldBlock("ÁLBUM DE DESTINO") {
                    textField("Obtura", text: $model.bridgeAlbumName)
                }
            }
        }
    }

    private func fieldBlock<Content: View>(_ label: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label)
                .font(.system(size: 8.5, weight: .bold))
                .tracking(0.7)
                .foregroundStyle(Theme.textMuted)
                .lineLimit(1)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func textField(_ placeholder: String, text: Binding<String>) -> some View {
        TextField(placeholder, text: text)
            .textFieldStyle(.plain)
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(Theme.textPrimary)
            .padding(.horizontal, 9)
            .padding(.vertical, 7)
            .background(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(Theme.chassis.opacity(0.75))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(Theme.hairline, lineWidth: 1)
            )
            .disabled(model.bridgeBusy)
    }

    private var actionsRow: some View {
        HStack(spacing: 8) {
            ObturaButton("Salvar Configuração", systemImage: "checkmark.circle", kind: .secondary, disabled: model.bridgeBusy) {
                Task { await model.saveBridgeConfig() }
            }
            ObturaButton("Executar Dry-Run", systemImage: "play.circle", kind: .secondary, disabled: model.bridgeBusy) {
                Task { await model.runBridge(dryRun: true) }
            }
            Spacer(minLength: 4)
            if model.bridgeBusy {
                ProgressView()
                    .controlSize(.small)
                    .tint(Theme.amber)
            }
            ObturaButton("Executar Ponte Agora", systemImage: "arrow.triangle.2.circlepath", kind: .primary, disabled: model.bridgeBusy) {
                Task { await model.runBridge(dryRun: false) }
            }
        }
    }

    private var auditSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                SectionLabel("LOG DE AUDITORIA DA PONTE")
                Spacer()
                if let status = model.bridgeStatus {
                    Text("\(status.pendingCount) pendentes · \(status.syncedCount) encaminhadas")
                        .font(.mono(9.5, weight: .medium))
                        .foregroundStyle(Theme.textSecondary)
                }
            }
            if let runs = model.bridgeStatus?.recentRuns, !runs.isEmpty {
                VStack(spacing: 7) {
                    ForEach(Array(runs.enumerated()), id: \.offset) { _, run in
                        HStack(alignment: .top, spacing: 10) {
                            VStack(alignment: .leading, spacing: 3) {
                                HStack(spacing: 6) {
                                    Text(run.mode.uppercased())
                                        .font(.mono(9.5, weight: .bold))
                                        .foregroundStyle(Theme.textPrimary)
                                    if run.dryRun {
                                        Text("DRY-RUN")
                                            .font(.mono(8.5, weight: .bold))
                                            .foregroundStyle(Theme.amber)
                                            .padding(.horizontal, 4)
                                            .padding(.vertical, 1.5)
                                            .background(
                                                RoundedRectangle(cornerRadius: 4, style: .continuous)
                                                    .fill(Theme.amber.opacity(0.14))
                                            )
                                    }
                                    Text("· \(run.processedCount) itens")
                                        .font(.mono(9.5, weight: .semibold))
                                        .foregroundStyle(Theme.amber)
                                }
                                Text(run.message.isEmpty ? "—" : run.message)
                                    .font(.system(size: 11))
                                    .foregroundStyle(Theme.textSecondary)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            Spacer(minLength: 8)
                            Text(Format.clockTime(run.timestamp))
                                .font(.mono(9.5, weight: .medium))
                                .foregroundStyle(Theme.textMuted)
                        }
                        .padding(10)
                        .background(
                            RoundedRectangle(cornerRadius: 9, style: .continuous)
                                .fill(Theme.chassis)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 9, style: .continuous)
                                .stroke(Theme.hairline, lineWidth: 1)
                        )
                    }
                }
            } else {
                Text("Nenhuma execução registrada. Execute um dry-run para validar.")
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textMuted)
            }
        }
    }
}
