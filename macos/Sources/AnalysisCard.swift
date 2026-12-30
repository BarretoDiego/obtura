import SwiftUI

struct AnalysisCard: View {
    @EnvironmentObject var model: AppModel
    let capture: Capture

    private var report: AnalysisReport? { model.analysisByCapture[capture.id] }
    private var isLoading: Bool { model.analysisLoadingId == capture.id }
    private var errorText: String? { model.analysisErrors[capture.id] }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                SectionLabel("ANÁLISE FOTOGRÁFICA")
                Spacer()
                Text(metaText)
                    .font(.mono(9.5, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
            }
            if let report {
                reportBody(report)
            } else if isLoading {
                loadingRow
            } else {
                Text("Estatísticas reais da imagem, veredito, pontos fortes, melhorias, dicas e ajustes RAW sugeridos.")
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)
                ObturaButton("Analisar foto", systemImage: "sparkles", kind: .secondary, fullWidth: true) {
                    model.runAnalysisNow()
                }
            }
            if let errorText {
                Text(errorText)
                    .font(.system(size: 11))
                    .foregroundStyle(Color(hex: 0xFF8A8D))
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .inspectorCard()
    }

    private var metaText: String {
        if isLoading { return "Rust · analisando…" }
        if let report { return "Rust · \(Format.fixed(report.elapsedMs, decimals: 1)) ms" }
        return "Rust · — ms"
    }

    private var loadingRow: some View {
        HStack(spacing: 8) {
            ProgressView()
                .controlSize(.small)
                .tint(Theme.amber)
            Text("Medindo histograma, nitidez e balanço de cor…")
                .font(.system(size: 11.5))
                .foregroundStyle(Theme.textSecondary)
        }
    }

    private func reportBody(_ report: AnalysisReport) -> some View {
        let s = report.imageStats
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                HStack(alignment: .firstTextBaseline, spacing: 0) {
                    Text("\(report.score)")
                        .font(.system(size: 30, weight: .bold, design: .rounded))
                        .foregroundStyle(Theme.scoreColor(report.score))
                    Text("/100")
                        .font(.system(size: 10.5, weight: .semibold))
                        .foregroundStyle(Theme.textMuted)
                }
                Text(report.verdict)
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundStyle(Theme.textPrimary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: 6) {
                statTile("Luma média", "\(Int(s.meanLuma.rounded()))/255")
                statTile("Altas luzes", "\(Format.fixed(s.highlightClippingPct, decimals: 1))%")
                statTile("Sombras", "\(Format.fixed(s.shadowCrushingPct, decimals: 1))%")
                statTile("Contraste", "\(Int(s.contrast.rounded()))/100")
                statTile("Saturação", "\(Int(s.saturation.rounded()))/100")
                statTile("Nitidez", "\(Int(s.sharpness.rounded()))")
                statTile("Ruído", Format.fixed(s.noise, decimals: 1))
                statTile("Balanço", s.castLabel)
            }
            if !report.strengths.isEmpty {
                bulletSection(title: "Pontos fortes", items: report.strengths, icon: "checkmark.circle.fill", tint: Theme.emerald)
            }
            if !report.improvements.isEmpty {
                bulletSection(title: "Melhorias", items: report.improvements, icon: "arrow.up.right.circle.fill", tint: Theme.amber)
            }
            if !report.quickTips.isEmpty {
                bulletSection(title: "Dicas rápidas", items: report.quickTips, icon: "lightbulb.fill", tint: Theme.cyan)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("AJUSTES SUGERIDOS")
                    .font(.system(size: 9, weight: .bold))
                    .tracking(0.7)
                    .foregroundStyle(Theme.textMuted)
                Text(report.suggestedAdjustments.summary)
                    .font(.mono(9.5, weight: .medium))
                    .foregroundStyle(Theme.amber)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(
                        RoundedRectangle(cornerRadius: 7, style: .continuous)
                            .fill(Theme.obsidian.opacity(0.55))
                    )
                ObturaButton("Carregar ajustes sugeridos no editor", systemImage: "wand.and.stars", kind: .secondary, fullWidth: true, compact: true) {
                    model.applySuggestedAdjustments()
                }
            }
            HStack(spacing: 8) {
                if isLoading {
                    ProgressView()
                        .controlSize(.mini)
                        .tint(Theme.amber)
                }
                Spacer()
                ObturaButton("Analisar novamente", systemImage: "arrow.clockwise", kind: .ghost, compact: true, disabled: model.analysisLoadingId != nil) {
                    model.runAnalysisNow()
                }
            }
        }
    }

    private func statTile(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label.uppercased())
                .font(.system(size: 7.5, weight: .semibold))
                .tracking(0.4)
                .foregroundStyle(Theme.textMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text(value)
                .font(.mono(10.5, weight: .semibold))
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .padding(.horizontal, 6)
        .padding(.vertical, 5)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            RoundedRectangle(cornerRadius: 6, style: .continuous)
                .fill(Theme.obsidian.opacity(0.55))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 6, style: .continuous)
                .stroke(Theme.hairline, lineWidth: 0.7)
        )
    }

    private func bulletSection(title: String, items: [String], icon: String, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(title.uppercased())
                .font(.system(size: 9, weight: .bold))
                .tracking(0.7)
                .foregroundStyle(Theme.textMuted)
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                    HStack(alignment: .top, spacing: 6) {
                        Image(systemName: icon)
                            .font(.system(size: 9.5, weight: .semibold))
                            .foregroundStyle(tint)
                            .padding(.top, 1.5)
                        Text(item)
                            .font(.system(size: 11))
                            .foregroundStyle(Theme.textSecondary)
                            .lineSpacing(1.5)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        }
    }
}
