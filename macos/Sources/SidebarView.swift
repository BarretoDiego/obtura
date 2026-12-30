import SwiftUI

struct SidebarView: View {
    @EnvironmentObject var model: AppModel

    private let lensFilters: [(id: String, badge: String?, icon: String?, title: String)] = [
        ("all", nil, "rectangle.stack", "Todas as lentes"),
        ("13mm", "13mm", nil, "0.6× · 13mm Ultrawide"),
        ("24mm", "24mm", nil, "1× · 24mm Wide"),
        ("69mm", "69mm", nil, "3× · 69mm Tele"),
        ("dual", "DUAL", nil, "Dual-Cam (Paralela)"),
    ]
    private let formatFilters: [(id: String, title: String)] = [
        ("all", "Todos"),
        ("raw", "RAW DNG"),
        ("jpeg", "JPEG"),
    ]
    private let styleFilters: [(id: String, title: String)] = [
        ("all", "Todos"),
        ("street", "Rua SP"),
        ("night", "Noturna"),
        ("architecture", "Arquitetura"),
        ("trail", "Trilhas"),
        ("beach", "Praia"),
    ]

    var body: some View {
        VStack(spacing: 0) {
            ScrollView(.vertical, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 18) {
                    searchSection
                    lensSection
                    formatStyleSection
                    recipeSection
                }
                .padding(.horizontal, 14)
                .padding(.top, 16)
                .padding(.bottom, 18)
            }
            Hairline()
            bridgeFooter
        }
        .background(Theme.chassis)
    }

    private var searchSection: some View {
        VStack(alignment: .leading, spacing: 7) {
            SectionLabel("BUSCAR NA MESA DE LUZ")
            HStack(spacing: 6) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 11, weight: .medium))
                    .foregroundStyle(Theme.textMuted)
                TextField("Paulista, 69mm, CineStill…", text: $model.searchQuery)
                    .textFieldStyle(.plain)
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.textPrimary)
                    .tint(Theme.amber)
                if !model.searchQuery.isEmpty {
                    Button {
                        model.searchQuery = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .font(.system(size: 11))
                            .foregroundStyle(Theme.textMuted)
                    }
                    .buttonStyle(.plain)
                    .help("Limpar busca")
                }
            }
            .padding(.horizontal, 9)
            .padding(.vertical, 7)
            .background(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(Theme.elevated.opacity(0.75))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(Theme.hairline, lineWidth: 1)
            )
        }
    }

    private var lensSection: some View {
        VStack(alignment: .leading, spacing: 5) {
            SectionLabel("LENTES GALAXY S24")
            ForEach(lensFilters, id: \.id) { item in
                FilterRow(
                    title: item.title,
                    badge: item.badge,
                    systemImage: item.icon,
                    active: model.filterLens == item.id
                ) {
                    model.setLens(item.id)
                }
            }
        }
    }

    private var formatStyleSection: some View {
        VStack(alignment: .leading, spacing: 11) {
            VStack(alignment: .leading, spacing: 7) {
                SectionLabel("FORMATO & ESTILO")
                HStack(spacing: 6) {
                    ForEach(formatFilters, id: \.id) { item in
                        ChipButton(item.title, active: model.filterFormat == item.id) {
                            model.setFormat(item.id)
                        }
                    }
                }
            }
            FlowLayout(spacing: 6) {
                ForEach(styleFilters, id: \.id) { item in
                    ChipButton(item.title, active: model.filterStyle == item.id) {
                        model.setStyle(item.id)
                    }
                }
            }
        }
    }

    private var recipeSection: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 6) {
                SectionLabel("RECEITAS DE FILME (FILTRO)")
                Spacer()
                Text("\(model.recipes.count)")
                    .font(.mono(9, weight: .semibold))
                    .foregroundStyle(Theme.textMuted)
            }
            FilterRow(title: "Todas as receitas", active: model.filterRecipe == "all", compact: true) {
                model.setRecipeFilter("all")
            }
            LazyVStack(alignment: .leading, spacing: 0) {
                ForEach(model.recipes) { recipe in
                    RecipeFilterRow(recipe: recipe, active: model.filterRecipe == recipe.id) {
                        model.setRecipeFilter(recipe.id)
                    }
                }
            }
        }
    }

    private var bridgeFooter: some View {
        VStack(alignment: .leading, spacing: 9) {
            Button {
                model.openBridge()
            } label: {
                HStack(spacing: 6) {
                    Circle()
                        .fill(bridgeTint)
                        .frame(width: 6, height: 6)
                        .shadow(color: bridgeTint.opacity(0.6), radius: 3)
                    Text("Ponte ativa")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Theme.textSecondary)
                    Spacer()
                    Text(model.bridgeStatus?.mode ?? "disabled")
                        .font(.mono(10, weight: .semibold))
                        .foregroundStyle(Theme.textPrimary)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .help("Abrir Ponte Revela / Google Fotos")

            HStack {
                Text("Motor nativo")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textSecondary)
                Spacer()
                Text("Rust f32 SIMD-ready")
                    .font(.mono(9.5, weight: .semibold))
                    .foregroundStyle(Theme.amber)
            }
            HStack {
                Text("Privacidade")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textSecondary)
                Spacer()
                Text("Tailnet · Local-First")
                    .font(.system(size: 10.5, weight: .semibold))
                    .foregroundStyle(Theme.emerald)
            }
            if let status = model.bridgeStatus {
                Text("\(status.pendingCount) pendentes · \(status.syncedCount) encaminhadas")
                    .font(.mono(9.5, weight: .medium))
                    .foregroundStyle(Theme.textMuted)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 13)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.obsidian.opacity(0.55))
    }

    private var bridgeTint: Color {
        guard let mode = model.bridgeStatus?.mode else { return Theme.textMuted }
        switch mode {
        case "disabled": return Theme.textMuted
        case "dry-run": return Theme.amber
        default: return Theme.emerald
        }
    }
}
