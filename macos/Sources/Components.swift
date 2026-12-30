import SwiftUI

// MARK: - Small building blocks

struct Hairline: View {
    var body: some View {
        Rectangle()
            .fill(Theme.hairline)
            .frame(height: 1)
    }
}

struct SectionLabel: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text.uppercased())
            .font(.system(size: 9.5, weight: .bold))
            .tracking(1.05)
            .foregroundStyle(Theme.textSecondary)
            .lineLimit(1)
    }
}

struct BadgeTag: View {
    let text: String
    var tint: Color = Theme.textPrimary
    var body: some View {
        Text(text)
            .font(.system(size: 9.5, weight: .semibold))
            .foregroundStyle(tint)
            .lineLimit(1)
            .padding(.horizontal, 6)
            .padding(.vertical, 2.5)
            .background(
                RoundedRectangle(cornerRadius: 5, style: .continuous)
                    .fill(Color.black.opacity(0.62))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 5, style: .continuous)
                    .stroke(tint.opacity(0.35), lineWidth: 0.7)
            )
    }
}

struct StatusPill: View {
    let text: String
    var tint: Color = Theme.textSecondary
    var systemImage: String? = nil
    var showsDot: Bool = true

    var body: some View {
        HStack(spacing: 5) {
            if showsDot {
                Circle()
                    .fill(tint)
                    .frame(width: 6, height: 6)
                    .shadow(color: tint.opacity(0.7), radius: 3)
            }
            if let systemImage {
                Image(systemName: systemImage)
                    .font(.system(size: 9.5, weight: .semibold))
                    .foregroundStyle(tint)
            }
            Text(text)
                .font(.system(size: 10.5, weight: .medium))
                .foregroundStyle(Theme.textPrimary.opacity(0.92))
                .lineLimit(1)
                .monospacedDigit()
        }
        .padding(.horizontal, 9)
        .padding(.vertical, 4)
        .background(Capsule(style: .continuous).fill(Color.white.opacity(0.055)))
        .overlay(Capsule(style: .continuous).stroke(tint.opacity(0.22), lineWidth: 0.8))
    }
}

// MARK: - Buttons

enum ObturaButtonKind {
    case primary
    case secondary
    case ghost
    case destructive
    case cyan
}

struct ObturaButton: View {
    let title: String
    let systemImage: String?
    let kind: ObturaButtonKind
    let fullWidth: Bool
    let compact: Bool
    let disabled: Bool
    let action: () -> Void

    @State private var hovering = false

    init(
        _ title: String,
        systemImage: String? = nil,
        kind: ObturaButtonKind = .secondary,
        fullWidth: Bool = false,
        compact: Bool = false,
        disabled: Bool = false,
        action: @escaping () -> Void
    ) {
        self.title = title
        self.systemImage = systemImage
        self.kind = kind
        self.fullWidth = fullWidth
        self.compact = compact
        self.disabled = disabled
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            HStack(spacing: compact ? 4 : 6) {
                if let systemImage {
                    Image(systemName: systemImage)
                        .font(.system(size: compact ? 10 : 11.5, weight: .semibold))
                }
                Text(title)
                    .font(.system(size: compact ? 10.5 : 12, weight: .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.82)
            }
            .foregroundStyle(foreground)
            .padding(.horizontal, compact ? 9 : 12)
            .padding(.vertical, compact ? 5 : 8)
            .frame(maxWidth: fullWidth ? .infinity : nil)
            .background(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(background)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(border, lineWidth: 1)
            )
            .contentShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .opacity(disabled ? 0.42 : 1)
        .onHover { hovering = $0 }
        .animation(.easeOut(duration: 0.12), value: hovering)
    }

    private var foreground: Color {
        switch kind {
        case .primary, .cyan: return Color(hex: 0x0B0C0E)
        case .destructive: return Color(hex: 0xFF8A8D)
        case .ghost: return hovering ? Theme.textPrimary : Theme.textSecondary
        case .secondary: return Theme.textPrimary
        }
    }

    private var background: Color {
        switch kind {
        case .primary: return hovering ? Theme.amberBright : Theme.amber
        case .cyan: return hovering ? Color(hex: 0x7CD4FA) : Theme.cyan
        case .destructive: return Theme.crimson.opacity(hovering ? 0.24 : 0.14)
        case .ghost: return hovering ? Color.white.opacity(0.06) : Color.clear
        case .secondary: return hovering ? Theme.hover : Theme.elevated.opacity(0.8)
        }
    }

    private var border: Color {
        switch kind {
        case .primary, .cyan: return Color.clear
        case .destructive: return Theme.crimson.opacity(0.35)
        case .ghost: return Color.clear
        case .secondary: return Theme.hairlineStrong
        }
    }
}

struct ChipButton: View {
    let title: String
    let active: Bool
    let action: () -> Void
    @State private var hovering = false

    init(_ title: String, active: Bool, action: @escaping () -> Void) {
        self.title = title
        self.active = active
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 10.5, weight: active ? .semibold : .medium))
                .foregroundStyle(active ? Theme.amber : (hovering ? Theme.textPrimary : Theme.textSecondary))
                .padding(.horizontal, 9)
                .padding(.vertical, 4.5)
                .background(
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .fill(active ? Theme.amber.opacity(0.15) : (hovering ? Theme.hover.opacity(0.7) : Theme.elevated.opacity(0.55)))
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .stroke(active ? Theme.amber.opacity(0.5) : Theme.hairline, lineWidth: 1)
                )
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { hovering = $0 }
    }
}

// MARK: - Sidebar rows

struct FilterRow: View {
    let title: String
    var badge: String? = nil
    var systemImage: String? = nil
    let active: Bool
    var compact: Bool = false
    let action: () -> Void
    @State private var hovering = false

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if let badge {
                    Text(badge)
                        .font(.mono(9, weight: .bold))
                        .foregroundStyle(active ? Theme.amber : Theme.textMuted)
                        .frame(minWidth: 34)
                        .padding(.horizontal, 4)
                        .padding(.vertical, 2)
                        .background(
                            RoundedRectangle(cornerRadius: 4, style: .continuous)
                                .fill(active ? Theme.amber.opacity(0.16) : Color.white.opacity(0.05))
                        )
                }
                if let systemImage {
                    Image(systemName: systemImage)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(active ? Theme.amber : Theme.textMuted)
                        .frame(width: 16)
                }
                Text(title)
                    .font(.system(size: compact ? 11 : 11.5, weight: active ? .semibold : .medium))
                    .foregroundStyle(active ? Theme.textPrimary : Theme.textSecondary)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, compact ? 4.5 : 6.5)
            .background(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(active ? Theme.amber.opacity(0.13) : (hovering ? Color.white.opacity(0.045) : Color.clear))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(active ? Theme.amber.opacity(0.32) : Color.clear, lineWidth: 1)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { hovering = $0 }
    }
}

struct RecipeFilterRow: View {
    let recipe: FilmRecipe
    let active: Bool
    let action: () -> Void
    @State private var hovering = false

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                Text(recipe.name)
                    .font(.system(size: 11, weight: active ? .semibold : .medium))
                    .foregroundStyle(active ? Theme.textPrimary : Theme.textSecondary)
                    .lineLimit(1)
                Spacer(minLength: 4)
                Text(recipe.shortCode)
                    .font(.mono(8.5, weight: .bold))
                    .foregroundStyle(active ? Theme.amber : Theme.textMuted)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 4.5)
            .background(
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .fill(active ? Theme.amber.opacity(0.13) : (hovering ? Color.white.opacity(0.04) : Color.clear))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .stroke(active ? Theme.amber.opacity(0.28) : Color.clear, lineWidth: 1)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { hovering = $0 }
    }
}

// MARK: - Segmented control

struct SegmentOption<Value: Hashable>: Identifiable {
    let value: Value
    let title: String
    let enabled: Bool
    var id: Value { value }

    init(_ value: Value, _ title: String, enabled: Bool = true) {
        self.value = value
        self.title = title
        self.enabled = enabled
    }
}

struct ObturaSegmented<Value: Hashable>: View {
    let options: [SegmentOption<Value>]
    @Binding var selection: Value

    var body: some View {
        HStack(spacing: 2) {
            ForEach(options) { option in
                let active = option.value == selection
                Button {
                    if option.enabled { selection = option.value }
                } label: {
                    Text(option.title)
                        .font(.system(size: 10.5, weight: active ? .semibold : .medium))
                        .foregroundStyle(active ? Theme.textPrimary : Theme.textSecondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                        .background(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .fill(active ? Theme.hover : Color.clear)
                        )
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(!option.enabled)
                .opacity(option.enabled ? 1 : 0.32)
            }
        }
        .padding(2)
        .background(
            RoundedRectangle(cornerRadius: 8, style: .continuous)
                .fill(Theme.obsidian.opacity(0.78))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 8, style: .continuous)
                .stroke(Theme.hairline, lineWidth: 1)
        )
    }
}

// MARK: - Slider

struct ObturaSlider: View {
    let label: String
    @Binding var value: Double
    let range: ClosedRange<Double>
    let step: Double
    let valueText: String
    var onEditingChanged: ((Bool) -> Void)? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(label)
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
                Spacer()
                Text(valueText)
                    .font(.mono(10.5, weight: .medium))
                    .foregroundStyle(Theme.textPrimary)
            }
            Slider(value: $value, in: range, step: step, onEditingChanged: { editing in
                onEditingChanged?(editing)
            })
            .controlSize(.small)
            .tint(Theme.amber)
        }
    }
}

// MARK: - Cards & misc

struct ScoreRing: View {
    let score: Int
    var body: some View {
        ZStack {
            Circle()
                .stroke(Color.white.opacity(0.08), lineWidth: 3)
            Circle()
                .trim(from: 0, to: CGFloat(min(100, max(0, score))) / 100.0)
                .stroke(Theme.scoreColor(score), style: StrokeStyle(lineWidth: 3, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text("\(score)")
                .font(.mono(14, weight: .bold))
                .foregroundStyle(Theme.textPrimary)
        }
        .frame(width: 42, height: 42)
        .help("Crítica \(score)/100")
    }
}

struct MetaKVGrid: View {
    let items: [(String, String)]
    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    var body: some View {
        LazyVGrid(columns: columns, alignment: .leading, spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.0.uppercased())
                        .font(.system(size: 8.5, weight: .semibold))
                        .tracking(0.6)
                        .foregroundStyle(Theme.textMuted)
                        .lineLimit(1)
                    Text(item.1.isEmpty ? "—" : item.1)
                        .font(.system(size: 10.5, weight: .medium))
                        .foregroundStyle(Theme.textPrimary)
                        .monospacedDigit()
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

extension View {
    func inspectorCard() -> some View {
        self
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(Theme.card)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .stroke(Theme.hairline, lineWidth: 1)
            )
    }
}

// MARK: - Flow layout (wrapping chips)

struct FlowLayout: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        var widest: CGFloat = 0
        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x > 0, x + size.width > maxWidth {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
            widest = max(widest, x - spacing)
        }
        return CGSize(width: proposal.width ?? widest, height: y + rowHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        var y = bounds.minY
        var rowHeight: CGFloat = 0
        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x > bounds.minX, x + size.width > bounds.maxX {
                x = bounds.minX
                y += rowHeight + spacing
                rowHeight = 0
            }
            subview.place(at: CGPoint(x: x, y: y), anchor: .topLeading, proposal: ProposedViewSize(size))
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
    }
}

// MARK: - Toast

struct ToastOverlay: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        ZStack {
            if let toast = model.toast {
                HStack(spacing: 8) {
                    Image(systemName: toast.icon)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Theme.amber)
                    Text(toast.text)
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(Theme.textPrimary)
                        .lineLimit(2)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 9)
                .background(
                    Capsule(style: .continuous)
                        .fill(Color(hex: 0x1A1E25).opacity(0.96))
                )
                .overlay(
                    Capsule(style: .continuous)
                        .stroke(Theme.amber.opacity(0.35), lineWidth: 1)
                )
                .shadow(color: .black.opacity(0.5), radius: 18, x: 0, y: 8)
                .padding(.bottom, 18)
                .padding(.horizontal, 20)
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .id(toast.id)
            }
        }
        .animation(.spring(response: 0.34, dampingFraction: 0.82), value: model.toast)
        .allowsHitTesting(false)
    }
}
