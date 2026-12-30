import SwiftUI

struct DevelopCard: View {
    @EnvironmentObject var model: AppModel
    let capture: Capture
    @Binding var showSaveRecipe: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                SectionLabel("MOTOR RAW RUST · RECEITAS & REVELAÇÃO")
                Spacer()
                Button("Resetar") {
                    model.resetDevelop()
                }
                .buttonStyle(.plain)
                .font(.system(size: 10.5, weight: .semibold))
                .foregroundStyle(Theme.textSecondary)
                .help("Voltar à receita neutra")
            }

            HStack(spacing: 8) {
                Picker("", selection: Binding(
                    get: { model.selectedRecipeId },
                    set: { newValue in
                        if newValue != model.selectedRecipeId { model.selectRecipe(newValue) }
                    }
                )) {
                    ForEach(model.recipes) { recipe in
                        Text(recipe.menuLabel).tag(recipe.id)
                    }
                }
                .labelsHidden()
                .pickerStyle(.menu)
                .controlSize(.small)
                .frame(maxWidth: .infinity, alignment: .leading)

                ObturaButton("Salvar", systemImage: "plus", kind: .secondary, compact: true) {
                    showSaveRecipe = true
                }
                .help("Salvar ajustes atuais como nova receita")
            }

            if let recipe = model.selectedRecipe {
                Text(recipe.summary)
                    .font(.system(size: 10.5))
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(3)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Hairline()

            ObturaSlider(
                label: "Exposição",
                value: binding(\.exposureEv),
                range: -2.5...2.5,
                step: 0.1,
                valueText: Format.signed(model.adjustments.exposureEv, decimals: 1)
            )
            ObturaSlider(
                label: "Altas luzes",
                value: binding(\.highlights),
                range: -1...1,
                step: 0.05,
                valueText: Format.fixed(model.adjustments.highlights, decimals: 2)
            )
            ObturaSlider(
                label: "Sombras",
                value: binding(\.shadows),
                range: -1...1,
                step: 0.05,
                valueText: Format.fixed(model.adjustments.shadows, decimals: 2)
            )
            ObturaSlider(
                label: "Claridade",
                value: binding(\.clarity),
                range: -0.8...1,
                step: 0.05,
                valueText: Format.fixed(model.adjustments.clarity, decimals: 2)
            )
            ObturaSlider(
                label: "Halation",
                value: binding(\.halation),
                range: 0...1,
                step: 0.05,
                valueText: Format.fixed(model.adjustments.halation, decimals: 2)
            )
            ObturaSlider(
                label: "Grão",
                value: binding(\.grainAmount),
                range: 0...1,
                step: 0.05,
                valueText: Format.fixed(model.adjustments.grainAmount, decimals: 2)
            )
            ObturaSlider(
                label: "Saturação",
                value: binding(\.saturation),
                range: -1...1,
                step: 0.05,
                valueText: Format.fixed(model.adjustments.saturation, decimals: 2)
            )

            Hairline()

            HStack(spacing: 8) {
                Toggle("Monocromático P&B", isOn: Binding(
                    get: { model.adjustments.monochrome },
                    set: { newValue in model.updateAdjustments { $0.monochrome = newValue } }
                ))
                .toggleStyle(.switch)
                .controlSize(.mini)
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(Theme.textSecondary)

                Spacer(minLength: 4)

                Picker("", selection: Binding(
                    get: { model.adjustments.bwFilter },
                    set: { newValue in model.updateAdjustments { $0.bwFilter = newValue } }
                )) {
                    Text("Sem filtro").tag("none")
                    Text("Filtro Vermelho").tag("red")
                    Text("Filtro Laranja").tag("orange")
                    Text("Filtro Amarelo").tag("yellow")
                    Text("Filtro Verde").tag("green")
                }
                .labelsHidden()
                .pickerStyle(.menu)
                .controlSize(.small)
                .disabled(!model.adjustments.monochrome)
                .opacity(model.adjustments.monochrome ? 1 : 0.45)
            }

            ObturaButton(
                model.isDeveloping ? "Revelando…" : "Revelar no Motor RAW Rust",
                systemImage: model.isDeveloping ? nil : "wand.and.rays",
                kind: .primary,
                fullWidth: true,
                disabled: model.isDeveloping
            ) {
                model.runDevelopNow()
            }

            if let error = model.developError {
                Text(error)
                    .font(.system(size: 11))
                    .foregroundStyle(Color(hex: 0xFF8A8D))
                    .fixedSize(horizontal: false, vertical: true)
            }

            if model.developedPNG != nil {
                ObturaButton(
                    "Salvar prévia revelada (PNG)",
                    systemImage: "arrow.down.circle",
                    kind: .secondary,
                    fullWidth: true,
                    compact: true
                ) {
                    model.export(.developedPNG)
                }
            }
        }
        .inspectorCard()
    }

    private func binding(_ keyPath: WritableKeyPath<RawAdjustments, Double>) -> Binding<Double> {
        Binding(
            get: { model.adjustments[keyPath: keyPath] },
            set: { newValue in
                model.updateAdjustments { $0[keyPath: keyPath] = newValue }
            }
        )
    }
}

struct DepthCard: View {
    @EnvironmentObject var model: AppModel
    let capture: Capture

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel("DESFOQUE POR PROFUNDIDADE")
            Text("Importe um PNG em escala de cinza de 8 ou 16 bits alinhado à foto primária. O foco usa profundidade relativa, de perto (0%) a longe (100%).")
                .font(.system(size: 11))
                .foregroundStyle(Theme.textSecondary)
                .lineSpacing(1.5)
                .fixedSize(horizontal: false, vertical: true)

            HStack(spacing: 8) {
                ObturaButton("Selecionar PNG", systemImage: "folder", kind: .secondary, compact: true) {
                    model.pickDepthMap()
                }
                Text(model.depthMapName.isEmpty ? "Nenhum mapa selecionado" : model.depthMapName)
                    .font(.system(size: 10.5, weight: .medium))
                    .foregroundStyle(model.depthMapName.isEmpty ? Theme.textMuted : Theme.textPrimary)
                    .lineLimit(1)
                    .truncationMode(.middle)
                Spacer(minLength: 0)
                if !model.depthMapName.isEmpty {
                    Button {
                        model.clearDepthMap()
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .font(.system(size: 11))
                            .foregroundStyle(Theme.textMuted)
                    }
                    .buttonStyle(.plain)
                    .help("Remover mapa de profundidade")
                }
            }

            Toggle("As áreas claras do mapa são as mais próximas", isOn: Binding(
                get: { model.depthNearWhite },
                set: { newValue in model.setDepthNearWhite(newValue) }
            ))
            .toggleStyle(.switch)
            .controlSize(.mini)
            .font(.system(size: 11, weight: .medium))
            .foregroundStyle(Theme.textSecondary)

            ObturaSlider(
                label: "Plano de foco",
                value: Binding(
                    get: { model.depthFocus },
                    set: { newValue in model.setDepthFocus(newValue) }
                ),
                range: 0...100,
                step: 1,
                valueText: "\(Int(model.depthFocus.rounded()))%"
            )
            ObturaSlider(
                label: "Faixa nítida",
                value: Binding(
                    get: { model.depthBand },
                    set: { newValue in model.setDepthBand(newValue) }
                ),
                range: 0...25,
                step: 1,
                valueText: "±\(Int(model.depthBand.rounded()))%"
            )
            ObturaSlider(
                label: "Raio máximo",
                value: Binding(
                    get: { model.depthRadius },
                    set: { newValue in model.setDepthRadius(newValue) }
                ),
                range: 0...32,
                step: 1,
                valueText: "\(Int(model.depthRadius.rounded())) px"
            )

            FlowLayout(spacing: 6) {
                ObturaButton(
                    "Aplicar desfoque",
                    systemImage: "camera.filters",
                    kind: .secondary,
                    compact: true,
                    disabled: model.depthMapData == nil || model.isBokehRunning
                ) {
                    model.runBokehNow(example: false)
                }
                if capture.id == model.depthExampleCaptureId {
                    ObturaButton(
                        "Testar mapa de exemplo",
                        systemImage: "sparkles",
                        kind: .secondary,
                        compact: true,
                        disabled: model.isBokehRunning
                    ) {
                        model.runBokehNow(example: true)
                    }
                }
                if model.bokehPNG != nil {
                    ObturaButton("Baixar PNG", systemImage: "arrow.down.circle", kind: .cyan, compact: true) {
                        model.export(.bokehPNG)
                    }
                }
            }

            statusView
        }
        .inspectorCard()
    }

    @ViewBuilder private var statusView: some View {
        if model.isBokehRunning {
            HStack(spacing: 7) {
                ProgressView()
                    .controlSize(.small)
                    .tint(Theme.cyan)
                Text("Calculando o desfoque…")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textSecondary)
            }
        } else if let error = model.bokehError {
            Text(error)
                .font(.system(size: 11))
                .foregroundStyle(Color(hex: 0xFF8A8D))
                .fixedSize(horizontal: false, vertical: true)
        } else if !model.bokehStatus.isEmpty {
            Text(model.bokehStatus)
                .font(.system(size: 11))
                .foregroundStyle(Theme.textSecondary)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}
