import SwiftUI

struct LightTableView: View {
    @EnvironmentObject var model: AppModel

    private let columns = [
        GridItem(.adaptive(minimum: 214, maximum: 320), spacing: 16, alignment: .top),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            if model.captures.isEmpty {
                if model.isLoadingCaptures {
                    loadingState
                } else {
                    emptyState
                }
            } else {
                ScrollView(.vertical) {
                    LazyVGrid(columns: columns, spacing: 16) {
                        ForEach(model.captures) { capture in
                            CaptureCard(capture: capture, selected: capture.id == model.selectedCaptureId)
                                .onTapGesture {
                                    model.selectCapture(capture.id)
                                }
                        }
                    }
                    .padding(.horizontal, 22)
                    .padding(.top, 4)
                    .padding(.bottom, 26)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(
            LinearGradient(
                colors: [Theme.obsidian, Color(hex: 0x0B0D11)],
                startPoint: .top,
                endPoint: .bottom
            )
        )
    }

    private var header: some View {
        HStack(alignment: .bottom, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Mesa de Luz")
                    .font(.system(size: 25, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Text(model.activeFilterDescription)
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
            }
            Spacer(minLength: 8)
            HStack(spacing: 8) {
                if model.isLoadingCaptures {
                    ProgressView()
                        .controlSize(.small)
                        .tint(Theme.amber)
                }
                if model.hasActiveFilters {
                    ObturaButton("Limpar filtros", systemImage: "xmark.circle", kind: .ghost, compact: true) {
                        model.clearFilters()
                    }
                }
                ObturaButton("Atualizar", systemImage: "arrow.clockwise", kind: .ghost, compact: true) {
                    Task { await model.refreshAll() }
                }
            }
        }
        .padding(.horizontal, 22)
        .padding(.top, 18)
        .padding(.bottom, 12)
    }

    private var loadingState: some View {
        VStack(spacing: 10) {
            ProgressView()
                .controlSize(.small)
                .tint(Theme.amber)
            Text("Carregando mesa de luz…")
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(Theme.textSecondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var emptyState: some View {
        VStack(spacing: 14) {
            Spacer()
            ZStack {
                Circle()
                    .fill(Theme.amber.opacity(0.08))
                    .frame(width: 92, height: 92)
                Image(systemName: "camera.aperture")
                    .font(.system(size: 38, weight: .regular))
                    .foregroundStyle(Theme.amber)
            }
            Text("Nenhuma captura encontrada")
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(Theme.textPrimary)
            Text("Ajuste os filtros na barra lateral ou pareie seu Galaxy S24 para enviar novas capturas RAW/JPEG pela malha.")
                .font(.system(size: 12))
                .foregroundStyle(Theme.textSecondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 360)
            if model.hasActiveFilters {
                ObturaButton("Limpar filtros", systemImage: "xmark.circle", kind: .secondary, compact: true) {
                    model.clearFilters()
                }
            }
            Spacer()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(.horizontal, 24)
    }
}

struct CaptureCard: View {
    @EnvironmentObject var model: AppModel
    let capture: Capture
    let selected: Bool

    @State private var hovering = false

    private var imageURL: URL {
        model.api.url("/v1/captures/\(capture.id)/image")
    }

    private var recipeShortCode: String? {
        guard let ref = capture.recipeId ?? capture.lutId else { return nil }
        return model.recipes.first(where: { $0.id == ref })?.shortCode
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topLeading) {
                Color.clear
                    .aspectRatio(4.0 / 3.0, contentMode: .fit)
                    .overlay(
                        RemoteImage(
                            url: imageURL,
                            dataKey: capture.thumbnailDataKey,
                            maxPixel: 640,
                            contentMode: .fill
                        )
                    )
                    .clipped()
                    .background(Theme.obsidian)
                HStack(spacing: 4) {
                    BadgeTag(text: "\(capture.equiv35mm)mm", tint: Theme.textPrimary)
                    if capture.hasRaw {
                        BadgeTag(text: "RAW DNG", tint: Theme.amber)
                    }
                    if capture.hasSecondary {
                        BadgeTag(text: "DUAL", tint: Theme.cyan)
                    }
                    if let recipeShortCode {
                        BadgeTag(text: recipeShortCode, tint: Color(hex: 0xF0ABFC))
                    }
                }
                .padding(9)
            }
            VStack(alignment: .leading, spacing: 5) {
                Text(capture.title)
                    .font(.system(size: 12.5, weight: .semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                Text(capture.cardLocation)
                    .font(.system(size: 10.5, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(capture.exifLine)
                        .font(.mono(9.5, weight: .medium))
                        .foregroundStyle(Theme.textMuted)
                        .lineLimit(1)
                    Spacer(minLength: 2)
                    Text("\(capture.critiqueScore)/100")
                        .font(.mono(10, weight: .semibold))
                        .foregroundStyle(Theme.amber)
                }
            }
            .padding(.horizontal, 11)
            .padding(.vertical, 10)
        }
        .background(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(hovering || selected ? Theme.elevated.opacity(0.95) : Theme.chassis)
        )
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .stroke(selected ? Theme.amber : (hovering ? Theme.hairlineStrong : Theme.hairline), lineWidth: selected ? 1.6 : 1)
        )
        .shadow(
            color: selected ? Theme.amber.opacity(0.16) : Color.black.opacity(0.28),
            radius: selected ? 14 : 8,
            x: 0,
            y: selected ? 5 : 3
        )
        .scaleEffect(hovering && !selected ? 1.012 : 1.0)
        .animation(.easeOut(duration: 0.14), value: hovering)
        .animation(.easeOut(duration: 0.14), value: selected)
        .onHover { hovering = $0 }
        .contextMenu {
            Button("Copiar ID da Captura") {
                model.copyToPasteboard(capture.id, toast: "ID copiado")
            }
            Button("Copiar SHA-256") {
                model.copyToPasteboard(capture.sha256, toast: "SHA-256 copiado")
            }
            Divider()
            Button("Copiar EXIF") {
                model.copyToPasteboard(
                    "\(capture.exifLine) · \(capture.equiv35mm)mm · \(capture.width)×\(capture.height)",
                    toast: "EXIF copiado"
                )
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityLabel("\(capture.title), \(capture.cardLocation), nota \(capture.critiqueScore) de 100")
    }
}
