import AppKit
import SwiftUI

struct InspectorView: View {
    @EnvironmentObject var model: AppModel
    @State private var showSaveRecipe = false
    @State private var newRecipeName = ""

    var body: some View {
        Group {
            if let capture = model.selectedCapture {
                VStack(spacing: 0) {
                    topSection(capture: capture)
                    Hairline()
                    ScrollView(.vertical) {
                        VStack(spacing: 12) {
                            HistogramCard(capture: capture)
                            AnalysisCard(capture: capture)
                            DevelopCard(capture: capture, showSaveRecipe: $showSaveRecipe)
                            DepthCard(capture: capture)
                            MetadataCard(capture: capture)
                            PaletteCard(capture: capture)
                            DownloadCard(capture: capture)
                        }
                        .padding(14)
                    }
                    .scrollIndicators(.automatic)
                }
            } else {
                emptyInspector
            }
        }
        .background(Theme.chassis)
        .alert("Nova receita de filme", isPresented: $showSaveRecipe) {
            TextField("Ex.: Paulista Noite 800T", text: $newRecipeName)
            Button("Cancelar", role: .cancel) { newRecipeName = "" }
            Button("Salvar") {
                let name = newRecipeName
                newRecipeName = ""
                Task { await model.saveCustomRecipe(named: name) }
            }
        } message: {
            Text("A receita usa os ajustes atuais do editor RAW e fica salva no Companion.")
        }
    }

    private func topSection(capture: Capture) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(capture.title)
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(Theme.textPrimary)
                        .lineLimit(1)
                    Text(capture.subtitle)
                        .font(.system(size: 11))
                        .foregroundStyle(Theme.textSecondary)
                        .lineLimit(1)
                }
                Spacer(minLength: 6)
                ScoreRing(score: capture.critiqueScore)
            }
            PreviewPanel(capture: capture)
        }
        .padding(.horizontal, 14)
        .padding(.top, 14)
        .padding(.bottom, 12)
    }

    private var emptyInspector: some View {
        VStack(spacing: 12) {
            Image(systemName: "slider.horizontal.below.rectangle")
                .font(.system(size: 34, weight: .light))
                .foregroundStyle(Theme.textMuted)
            Text("Nenhuma captura selecionada")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(Theme.textSecondary)
            Text("Selecione uma foto na Mesa de Luz para revelar no Motor RAW Rust, analisar a composição e inspecionar metadados.")
                .font(.system(size: 11.5))
                .foregroundStyle(Theme.textMuted)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 260)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(24)
    }
}

// MARK: - Preview

struct PreviewPanel: View {
    @EnvironmentObject var model: AppModel
    let capture: Capture

    private var modeBinding: Binding<ViewMode> {
        Binding(
            get: { model.viewMode },
            set: { newValue in model.viewMode = newValue }
        )
    }

    var body: some View {
        VStack(spacing: 8) {
            ObturaSegmented(
                options: [
                    SegmentOption(ViewMode.primary, "Primária"),
                    SegmentOption(ViewMode.secondary, "Secundária", enabled: capture.hasSecondary),
                    SegmentOption(ViewMode.developed, "RAW Rust", enabled: model.developedImage != nil),
                    SegmentOption(ViewMode.bokeh, "Desfoque", enabled: model.bokehImage != nil),
                ],
                selection: modeBinding
            )
            ZStack {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(Color.black.opacity(0.86))
                previewImage
                if model.isDeveloping {
                    VStack(spacing: 6) {
                        ProgressView()
                            .controlSize(.small)
                            .tint(Theme.amber)
                        Text("Revelando…")
                            .font(.system(size: 10, weight: .medium))
                            .foregroundStyle(Theme.textPrimary)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 9)
                    .background(
                        RoundedRectangle(cornerRadius: 9, style: .continuous)
                            .fill(Color.black.opacity(0.7))
                    )
                }
            }
            .frame(height: 236)
            .frame(maxWidth: .infinity)
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .stroke(Theme.hairline, lineWidth: 1)
            )
            .overlay(alignment: .bottomLeading) {
                HStack(spacing: 5) {
                    BadgeTag(
                        text: "\(capture.equiv35mm)mm · f/\(Format.fixed(capture.aperture, decimals: 1))",
                        tint: Theme.textPrimary
                    )
                    if capture.hasRaw {
                        BadgeTag(text: "DNG 12/16-BIT", tint: Theme.amber)
                    }
                    if model.viewMode == .developed {
                        BadgeTag(text: "RUST DEVELOPED", tint: Theme.amber)
                    }
                    if model.viewMode == .bokeh {
                        BadgeTag(text: "DESFOQUE", tint: Theme.cyan)
                    }
                }
                .padding(9)
            }
            .overlay(alignment: .topTrailing) {
                BadgeTag(text: latencyText, tint: latencyTint)
                    .padding(9)
            }
        }
    }

    @ViewBuilder private var previewImage: some View {
        switch model.viewMode {
        case .primary:
            RemoteImage(
                url: model.api.url("/v1/captures/\(ObturaAPI.encodePathSegment(capture.id))/image"),
                dataKey: capture.previewDataKey,
                maxPixel: 1600,
                contentMode: .fit
            )
            .padding(3)
        case .secondary:
            if capture.hasSecondary {
                RemoteImage(
                    url: model.api.url("/v1/captures/\(ObturaAPI.encodePathSegment(capture.id))/secondary"),
                    dataKey: capture.secondaryDataKey,
                    maxPixel: 1600,
                    contentMode: .fit
                )
                .padding(3)
            } else {
                primaryFallback
            }
        case .developed:
            if let image = model.developedImage {
                Image(nsImage: image)
                    .resizable()
                    .aspectRatio(contentMode: .fit)
                    .padding(3)
            } else {
                primaryFallback
            }
        case .bokeh:
            if let image = model.bokehImage {
                Image(nsImage: image)
                    .resizable()
                    .aspectRatio(contentMode: .fit)
                    .padding(3)
            } else {
                primaryFallback
            }
        }
    }

    private var primaryFallback: some View {
        RemoteImage(
            url: model.api.url("/v1/captures/\(ObturaAPI.encodePathSegment(capture.id))/image"),
            dataKey: capture.previewDataKey,
            maxPixel: 1600,
            contentMode: .fit
        )
        .padding(3)
    }

    private var latencyText: String {
        if let stats = model.developedStats {
            return "Rust · \(Format.fixed(stats.processingMs, decimals: 1)) ms"
        }
        return "Rust · pronto"
    }

    private var latencyTint: Color {
        model.developedStats != nil ? Theme.emerald : Theme.amber
    }
}

// MARK: - Histogram

struct HistogramCard: View {
    @EnvironmentObject var model: AppModel
    let capture: Capture

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            HStack {
                SectionLabel("HISTOGRAMA RGB / LUMA (64 BINS)")
                Spacer()
                Text(statsLabel)
                    .font(.mono(9.5, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
            }
            HistogramCanvas(
                luma: model.developedStats?.lumaHistogram ?? capture.histogram,
                red: model.developedStats?.redHistogram,
                green: model.developedStats?.greenHistogram,
                blue: model.developedStats?.blueHistogram
            )
            .frame(height: 84)
            .background(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(Color.black.opacity(0.42))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(Theme.hairline, lineWidth: 1)
            )
            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .inspectorCard()
    }

    private var statsLabel: String {
        if let stats = model.developedStats {
            return "Clip \(Format.fixed(stats.clippedHighlightsPct, decimals: 1))% · Crush \(Format.fixed(stats.crushedShadowsPct, decimals: 1))%"
        }
        return "Luma original"
    }
}

struct HistogramCanvas: View {
    let luma: [Int]
    let red: [Int]?
    let green: [Int]?
    let blue: [Int]?

    var body: some View {
        Canvas { context, size in
            let w = size.width
            let h = size.height
            for fraction in [0.25, 0.5, 0.75] {
                var line = Path()
                line.move(to: CGPoint(x: w * fraction, y: 0))
                line.addLine(to: CGPoint(x: w * fraction, y: h))
                context.stroke(
                    line,
                    with: .color(Color.white.opacity(fraction == 0.5 ? 0.08 : 0.05)),
                    lineWidth: 1
                )
            }
            if let red, let green, let blue {
                draw(red, in: &context, size: size, fill: Color(hex: 0xE5484D).opacity(0.22), stroke: Color(hex: 0xE5484D).opacity(0.85))
                draw(green, in: &context, size: size, fill: Color(hex: 0x22C55E).opacity(0.18), stroke: Color(hex: 0x22C55E).opacity(0.85))
                draw(blue, in: &context, size: size, fill: Color(hex: 0x38BDF8).opacity(0.20), stroke: Color(hex: 0x38BDF8).opacity(0.85))
            }
            if !luma.isEmpty {
                draw(luma, in: &context, size: size, fill: Color(hex: 0xF5A623).opacity(0.16), stroke: Color(hex: 0xF5A623).opacity(0.95), lineWidth: 1.3)
            }
        }
    }

    private func draw(
        _ bins: [Int],
        in context: inout GraphicsContext,
        size: CGSize,
        fill: Color,
        stroke: Color,
        lineWidth: CGFloat = 1
    ) {
        guard !bins.isEmpty, let maxValue = bins.max(), maxValue > 0 else { return }
        let w = size.width
        let h = size.height
        let step = w / CGFloat(max(1, bins.count - 1))
        var path = Path()
        path.move(to: CGPoint(x: 0, y: h))
        for idx in 0..<bins.count {
            let x = CGFloat(idx) * step
            let y = h - CGFloat(bins[idx]) / CGFloat(maxValue) * (h - 6)
            path.addLine(to: CGPoint(x: x, y: y))
        }
        path.addLine(to: CGPoint(x: w, y: h))
        path.closeSubpath()
        context.fill(path, with: .color(fill))
        context.stroke(path, with: .color(stroke), lineWidth: lineWidth)
    }
}

// MARK: - Palette & critique

struct PaletteCard: View {
    let capture: Capture

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            SectionLabel("PALETA DOMINANTE & CRÍTICA")
            if !capture.dominantColors.isEmpty {
                HStack(spacing: 8) {
                    ForEach(capture.dominantColors, id: \.self) { hex in
                        SwatchButton(hex: hex)
                    }
                }
            }
            Text(capture.critiqueSummary.isEmpty ? "Sem notas de crítica." : capture.critiqueSummary)
                .font(.system(size: 11.5))
                .foregroundStyle(Theme.textSecondary)
                .lineSpacing(2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .inspectorCard()
    }
}

struct SwatchButton: View {
    @EnvironmentObject var model: AppModel
    let hex: String
    @State private var hovering = false

    var body: some View {
        Button {
            model.copyToPasteboard(hex)
            model.showToast("Cor \(hex) copiada", icon: "eyedropper")
        } label: {
            RoundedRectangle(cornerRadius: 7, style: .continuous)
                .fill(Color(hexString: hex) ?? Theme.elevated)
                .frame(width: 30, height: 30)
                .overlay(
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .stroke(Color.white.opacity(hovering ? 0.5 : 0.18), lineWidth: 1)
                )
                .scaleEffect(hovering ? 1.08 : 1)
        }
        .buttonStyle(.plain)
        .onHover { hovering = $0 }
        .help("Copiar \(hex)")
    }
}

// MARK: - Downloads

struct DownloadCard: View {
    @EnvironmentObject var model: AppModel
    let capture: Capture

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            SectionLabel("EXPORTAR")
            HStack(spacing: 8) {
                ObturaButton("Baixar Foto", systemImage: "photo", kind: .secondary, fullWidth: true, compact: true) {
                    model.export(.original)
                }
                ObturaButton("Baixar .DNG", systemImage: "doc", kind: .primary, fullWidth: true, compact: true, disabled: !capture.hasRaw) {
                    model.export(.raw)
                }
                ObturaButton("Baixar .XMP", systemImage: "doc.text", kind: .cyan, fullWidth: true, compact: true) {
                    model.export(.xmp)
                }
            }
        }
        .inspectorCard()
    }
}
