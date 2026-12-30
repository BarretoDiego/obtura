import SwiftUI

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: alpha)
    }

    init?(hexString: String) {
        var value = hexString.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.hasPrefix("#") { value.removeFirst() }
        guard value.count == 6, let int = UInt32(value, radix: 16) else { return nil }
        self.init(hex: int)
    }
}

enum Theme {
    static let obsidian = Color(hex: 0x090A0C)
    static let chassis = Color(hex: 0x121418)
    static let elevated = Color(hex: 0x1B1F26)
    static let hover = Color(hex: 0x232833)
    static let card = Color(hex: 0x15191F)
    static let amber = Color(hex: 0xF5A623)
    static let amberBright = Color(hex: 0xFFB84A)
    static let crimson = Color(hex: 0xE5484D)
    static let cyan = Color(hex: 0x38BDF8)
    static let emerald = Color(hex: 0x22C55E)
    static let textPrimary = Color(hex: 0xF4F5F7)
    static let textSecondary = Color(hex: 0x9CA3AF)
    static let textMuted = Color(hex: 0x6B7280)
    static let hairline = Color.white.opacity(0.10)
    static let hairlineStrong = Color.white.opacity(0.18)

    static func scoreColor(_ score: Int) -> Color {
        if score >= 85 { return emerald }
        if score >= 65 { return amber }
        return crimson
    }
}

extension Font {
    static func mono(_ size: CGFloat, weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .monospaced)
    }
}
