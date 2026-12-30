import AppKit
import CoreImage
import SwiftUI

enum QRCodeRenderer {
    static func image(from string: String) -> NSImage? {
        guard let data = string.data(using: .utf8),
              let filter = CIFilter(name: "CIQRCodeGenerator") else {
            return nil
        }
        filter.setValue(data, forKey: "inputMessage")
        filter.setValue("M", forKey: "inputCorrectionLevel")
        guard let output = filter.outputImage else { return nil }
        let context = CIContext()
        guard let cgImage = context.createCGImage(output, from: output.extent) else { return nil }
        let size = NSSize(width: output.extent.width, height: output.extent.height)
        return NSImage(cgImage: cgImage, size: size)
    }
}

struct PairingSheet: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        VStack(spacing: 0) {
            header
            Hairline()
            ScrollView(.vertical) {
                VStack(alignment: .leading, spacing: 18) {
                    pairTop
                    pendingSection
                    devicesSection
                }
                .padding(20)
            }
        }
        .frame(width: 740, height: 640)
        .background(Theme.obsidian)
        .preferredColorScheme(.dark)
        .overlay(alignment: .bottom) {
            ToastOverlay().environmentObject(model)
        }
        .onDisappear {
            model.stopPairingPolling()
        }
    }

    private var header: some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Pareamento v2 · Galaxy S24")
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Text("Protocolo SelfStream Hub (HMAC-SHA256 6 dígitos · zero segredos permanentes no QR)")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            Button {
                model.showPairingSheet = false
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

    private var pairTop: some View {
        HStack(alignment: .top, spacing: 18) {
            VStack(spacing: 10) {
                QRCodeCard(uri: model.pairSecret?.uri)
                ObturaButton("Gerar novo segredo QR", systemImage: "arrow.clockwise", kind: .primary, compact: true, disabled: model.isPairBusy) {
                    Task { await model.generatePairSecret() }
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                SectionLabel("URI DE PAREAMENTO (COPIE OU ESCANEIE NO APP OBTURA)")
                ZStack(alignment: .topLeading) {
                    RoundedRectangle(cornerRadius: 9, style: .continuous)
                        .fill(Theme.chassis)
                    RoundedRectangle(cornerRadius: 9, style: .continuous)
                        .stroke(Theme.hairline, lineWidth: 1)
                    if let uri = model.pairSecret?.uri {
                        Text(uri)
                            .font(.mono(10.5, weight: .regular))
                            .foregroundStyle(Theme.textPrimary)
                            .textSelection(.enabled)
                            .padding(10)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    } else {
                        Text("Clique em Gerar novo segredo QR…")
                            .font(.system(size: 11.5))
                            .foregroundStyle(Theme.textMuted)
                            .padding(10)
                    }
                }
                .frame(height: 104)
                HStack(spacing: 8) {
                    Text(expiryText)
                        .font(.mono(10, weight: .medium))
                        .foregroundStyle(Theme.textSecondary)
                    Spacer()
                    ObturaButton("Copiar URI", systemImage: "doc.on.doc", kind: .secondary, compact: true, disabled: model.pairSecret == nil) {
                        if let uri = model.pairSecret?.uri {
                            model.copyToPasteboard(uri, toast: "URI de pareamento copiada")
                        }
                    }
                }
                if let error = model.pairError {
                    Text(error)
                        .font(.system(size: 11))
                        .foregroundStyle(Color(hex: 0xFF8A8D))
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var expiryText: String {
        guard let secret = model.pairSecret else { return "Sem segredo ativo" }
        if Format.parseISO(secret.expiresAt) != nil {
            return "Expira às \(Format.clockTime(secret.expiresAt))"
        }
        return "Sem segredo ativo"
    }

    private var pendingSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                SectionLabel("SOLICITAÇÕES PENDENTES (CONFIRME OS 6 DÍGITOS)")
                Spacer()
                ObturaButton("Atualizar", systemImage: "arrow.clockwise", kind: .ghost, compact: true) {
                    Task { await model.refreshPairing() }
                }
            }
            if model.pairPending.isEmpty {
                Text("Nenhuma solicitação pendente. Escaneie o QR no app Obtura.")
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textMuted)
                    .padding(.vertical, 4)
            } else {
                VStack(spacing: 8) {
                    ForEach(model.pairPending, id: \.rowID) { claim in
                        pendingRow(claim)
                    }
                }
            }
        }
    }

    private func pendingRow(_ claim: PairPending) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 5) {
                    Text(claim.displayName)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Theme.textPrimary)
                    Text("(\(claim.displayPlatform))")
                        .font(.system(size: 10.5))
                        .foregroundStyle(Theme.textMuted)
                }
                Text(claim.code ?? "———")
                    .font(.mono(18, weight: .bold))
                    .tracking(2.5)
                    .foregroundStyle(Theme.amber)
            }
            Spacer()
            HStack(spacing: 6) {
                ObturaButton("Aprovar", systemImage: "checkmark", kind: .primary, compact: true, disabled: claim.claimId.isEmpty) {
                    Task { await model.approveClaim(claim.claimId) }
                }
                ObturaButton("Negar", systemImage: "xmark", kind: .destructive, compact: true, disabled: claim.claimId.isEmpty) {
                    Task { await model.denyClaim(claim.claimId) }
                }
            }
        }
        .padding(11)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(Theme.chassis)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .stroke(Theme.hairline, lineWidth: 1)
        )
    }

    private var devicesSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel("APARELHOS PAREADOS")
            if model.pairedDevices.isEmpty {
                Text("Nenhum aparelho pareado ainda.")
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textMuted)
            } else {
                VStack(spacing: 8) {
                    ForEach(Array(model.pairedDevices.enumerated()), id: \.offset) { _, device in
                        deviceRow(device)
                    }
                }
            }
        }
    }

    private func deviceRow(_ device: PairedDevice) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(device.name)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Theme.textPrimary)
                    Text(device.role)
                        .font(.system(size: 8.5, weight: .bold))
                        .foregroundStyle(Theme.amber)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1.5)
                        .background(
                            RoundedRectangle(cornerRadius: 4, style: .continuous)
                                .fill(Theme.amber.opacity(0.14))
                        )
                }
                Text("\(device.platform ?? "android") · ID \(device.id)")
                    .font(.mono(9.5, weight: .medium))
                    .foregroundStyle(Theme.textMuted)
                    .lineLimit(1)
                if let lastSeen = device.lastSeenAt, !lastSeen.isEmpty {
                    Text("Último contato: \(Format.mediumDate(lastSeen))")
                        .font(.system(size: 9.5))
                        .foregroundStyle(Theme.textMuted)
                }
            }
            Spacer()
            ObturaButton("Revogar", systemImage: "key.slash", kind: .destructive, compact: true) {
                Task { await model.revokeDevice(device.id) }
            }
        }
        .padding(11)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(Theme.chassis)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .stroke(Theme.hairline, lineWidth: 1)
        )
    }
}

struct QRCodeCard: View {
    let uri: String?

    var body: some View {
        VStack(spacing: 0) {
            if let uri, let image = QRCodeRenderer.image(from: uri) {
                Image(nsImage: image)
                    .interpolation(.none)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 156, height: 156)
                    .padding(10)
                    .background(Color.white)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            } else {
                ZStack {
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .fill(Color.white.opacity(0.06))
                    Image(systemName: "qrcode")
                        .font(.system(size: 46, weight: .light))
                        .foregroundStyle(Theme.textMuted)
                }
                .frame(width: 156, height: 156)
            }
        }
        .padding(12)
        .background(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(Theme.chassis)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke(Theme.hairline, lineWidth: 1)
        )
    }
}
