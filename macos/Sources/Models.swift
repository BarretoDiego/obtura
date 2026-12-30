import Foundation

// MARK: - Formatting helpers

enum Format {
    static func shutterSpeed(_ seconds: Double) -> String {
        guard seconds.isFinite, seconds > 0 else { return "—" }
        if seconds >= 1 { return String(format: "%.1fs", seconds) }
        let denom = Int((1.0 / seconds).rounded())
        return "1/\(max(denom, 1))s"
    }

    static func bytes(_ value: Int64) -> String {
        if value <= 0 { return "0 B" }
        if value < 1024 { return "\(value) B" }
        let kb = Double(value) / 1024.0
        if kb < 1024 { return String(format: "%.1f KB", kb) }
        return String(format: "%.2f MB", kb / 1024.0)
    }

    static func signed(_ value: Double, decimals: Int) -> String {
        let prefix = value >= 0 ? "+" : ""
        return "\(prefix)\(String(format: "%.\(decimals)f", value))"
    }

    static func fixed(_ value: Double, decimals: Int) -> String {
        String(format: "%.\(decimals)f", value)
    }

    static func shortCode(from name: String) -> String {
        let words = name.split(whereSeparator: { $0.isWhitespace })
        let code = words.compactMap { $0.first }.map { String($0).uppercased() }.joined().prefix(4)
        return code.isEmpty ? "CUST" : String(code)
    }

    private static let isoFractional: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    private static let isoPlain: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    static func parseISO(_ value: String) -> Date? {
        isoFractional.date(from: value) ?? isoPlain.date(from: value)
    }

    static func clockTime(_ value: String) -> String {
        guard let date = parseISO(value) else { return value }
        let f = DateFormatter()
        f.locale = Locale(identifier: "pt_BR")
        f.dateFormat = "HH:mm:ss"
        return f.string(from: date)
    }

    static func mediumDate(_ value: String) -> String {
        guard let date = parseISO(value) else { return value }
        let f = DateFormatter()
        f.locale = Locale(identifier: "pt_BR")
        f.dateFormat = "dd MMM yyyy · HH:mm"
        return f.string(from: date)
    }
}

// MARK: - RAW adjustments

struct RawAdjustments: Codable, Equatable {
    var exposureEv: Double = 0
    var contrast: Double = 0
    var highlights: Double = 0
    var shadows: Double = 0
    var whites: Double = 0
    var blacks: Double = 0
    var filmicCurve: Double = 0
    var tempShift: Double = 0
    var tintShift: Double = 0
    var vibrance: Double = 0
    var saturation: Double = 0
    var colorChrome: Double = 0
    var monochrome: Bool = false
    var bwFilter: String = "none"
    var splitShadowHue: Double = 220
    var splitShadowStrength: Double = 0
    var splitHighlightHue: Double = 42
    var splitHighlightStrength: Double = 0
    var clarity: Double = 0
    var grainAmount: Double = 0
    var grainSize: Double = 1
    var grainRoughness: Double = 0.5
    var halation: Double = 0
    var bloom: Double = 0
    var vignette: Double = 0
    var fadeBlacks: Double = 0
    var chromaticAberration: Double = 0

    enum CodingKeys: String, CodingKey {
        case exposureEv, contrast, highlights, shadows, whites, blacks, filmicCurve
        case tempShift, tintShift, vibrance, saturation, colorChrome, monochrome, bwFilter
        case splitShadowHue, splitShadowStrength, splitHighlightHue, splitHighlightStrength
        case clarity, grainAmount, grainSize, grainRoughness, halation, bloom, vignette
        case fadeBlacks, chromaticAberration
    }

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.init()
        exposureEv = try c.decodeIfPresent(Double.self, forKey: .exposureEv) ?? exposureEv
        contrast = try c.decodeIfPresent(Double.self, forKey: .contrast) ?? contrast
        highlights = try c.decodeIfPresent(Double.self, forKey: .highlights) ?? highlights
        shadows = try c.decodeIfPresent(Double.self, forKey: .shadows) ?? shadows
        whites = try c.decodeIfPresent(Double.self, forKey: .whites) ?? whites
        blacks = try c.decodeIfPresent(Double.self, forKey: .blacks) ?? blacks
        filmicCurve = try c.decodeIfPresent(Double.self, forKey: .filmicCurve) ?? filmicCurve
        tempShift = try c.decodeIfPresent(Double.self, forKey: .tempShift) ?? tempShift
        tintShift = try c.decodeIfPresent(Double.self, forKey: .tintShift) ?? tintShift
        vibrance = try c.decodeIfPresent(Double.self, forKey: .vibrance) ?? vibrance
        saturation = try c.decodeIfPresent(Double.self, forKey: .saturation) ?? saturation
        colorChrome = try c.decodeIfPresent(Double.self, forKey: .colorChrome) ?? colorChrome
        monochrome = try c.decodeIfPresent(Bool.self, forKey: .monochrome) ?? monochrome
        bwFilter = try c.decodeIfPresent(String.self, forKey: .bwFilter) ?? bwFilter
        splitShadowHue = try c.decodeIfPresent(Double.self, forKey: .splitShadowHue) ?? splitShadowHue
        splitShadowStrength = try c.decodeIfPresent(Double.self, forKey: .splitShadowStrength) ?? splitShadowStrength
        splitHighlightHue = try c.decodeIfPresent(Double.self, forKey: .splitHighlightHue) ?? splitHighlightHue
        splitHighlightStrength = try c.decodeIfPresent(Double.self, forKey: .splitHighlightStrength) ?? splitHighlightStrength
        clarity = try c.decodeIfPresent(Double.self, forKey: .clarity) ?? clarity
        grainAmount = try c.decodeIfPresent(Double.self, forKey: .grainAmount) ?? grainAmount
        grainSize = try c.decodeIfPresent(Double.self, forKey: .grainSize) ?? grainSize
        grainRoughness = try c.decodeIfPresent(Double.self, forKey: .grainRoughness) ?? grainRoughness
        halation = try c.decodeIfPresent(Double.self, forKey: .halation) ?? halation
        bloom = try c.decodeIfPresent(Double.self, forKey: .bloom) ?? bloom
        vignette = try c.decodeIfPresent(Double.self, forKey: .vignette) ?? vignette
        fadeBlacks = try c.decodeIfPresent(Double.self, forKey: .fadeBlacks) ?? fadeBlacks
        chromaticAberration = try c.decodeIfPresent(Double.self, forKey: .chromaticAberration) ?? chromaticAberration
    }

    mutating func applySuggested(_ s: SuggestedAdjustments) {
        func pct(_ value: Double) -> Double { min(1, max(-1, value / 100)) }
        exposureEv = min(2.5, max(-2.5, s.exposureEv))
        highlights = pct(s.highlights)
        shadows = pct(s.shadows)
        contrast = min(1.5, max(-0.95, pct(s.contrast)))
        tempShift = pct(s.tempShift)
        tintShift = pct(s.tintShift)
        saturation = pct(s.saturation)
        clarity = min(1, max(-0.8, pct(s.clarity)))
        grainAmount = min(1, max(0, s.grainAmount / 100))
        halation = min(1, max(0, s.halation / 100))
        vignette = pct(s.vignette)
    }
}

// MARK: - Recipes

struct FilmRecipe: Codable, Identifiable {
    let id: String
    let name: String
    let shortCode: String
    let inspiredBy: String
    let category: String
    let description: String
    let bestFor: String
    let isBuiltIn: Bool
    let slot: Int?
    let swatches: [String]
    let adjustments: RawAdjustments

    var menuLabel: String {
        "\(shortCode) · \(name)\(isBuiltIn ? "" : " ★")"
    }

    var summary: String {
        "\(inspiredBy) — \(description)"
    }
}

struct RecipesResponse: Codable {
    let recipes: [FilmRecipe]
    let total: Int
}

struct SaveRecipeRequest: Codable {
    let name: String
    let shortCode: String
    let inspiredBy: String
    let category: String
    let description: String
    let bestFor: String
    let swatches: [String]
    let adjustments: RawAdjustments
}

struct SaveRecipeResponse: Codable {
    let recipe: FilmRecipe
}

// MARK: - Captures

struct DngMetadata: Codable {
    let valid: Bool?
    let endianness: String
    let ifdOffset: Int?
    let ifdCount: Int
    let hasDngVersion: Bool
    let dngVersion: String?
    let description: String?
    let byteSize: Int?
    let sha256: String?

    var summary: String {
        var parts = [endianness, "\(ifdCount) IFDs"]
        if hasDngVersion { parts.append("DNG 1.4") }
        return parts.joined(separator: " · ")
    }
}

struct RichPhotoMetadata: Codable {
    let cameraMake: String
    let cameraModel: String
    let lensModel: String
    let sensorSize: String
    let megapixels: Double
    let bitDepth: String
    let colorSpace: String
    let oisActive: Bool
    let hardwareLevel: String

    let physicalFocalMm: Double
    let ev100: Double
    let meteringMode: String
    let focusMode: String
    let dofNearMeters: Double
    let dofFarMeters: String
    let hyperfocalMeters: Double
    let bracketingMode: String
    let dualSyncDeltaMs: Int?

    let latitude: Double?
    let longitude: Double?
    let altitudeMeters: Double?
    let compassHeadingDeg: Double
    let compassCardinal: String
    let pitchDeg: Double
    let rollDeg: Double
    let neighborhood: String
    let city: String
    let state: String
    let country: String
    let spotId: String
    let spotName: String
    let transportContext: String
    let solarPhase: String
    let solarElevationDeg: Double
    let weatherAtmosphere: String

    let colorHarmony: String
    let dynamicRangeStops: Double
    let clippedHighlightsPct: Double
    let crushedShadowsPct: Double
    let focusSharpnessScore: Int
    let keywords: [String]
    let fieldNotes: String
}

struct Capture: Codable, Identifiable {
    let id: String
    let capturedAt: String
    let syncedAt: String
    let sha256: String
    let deviceName: String
    let lensId: String
    let secondaryLensId: String?
    let equiv35mm: Int
    let aperture: Double
    let iso: Int
    let shutterSpeedSec: Double
    let whiteBalanceKelvin: Int
    let focusDistanceMeters: Double
    let evCompensation: Double
    let format: String
    let hasRaw: Bool
    let hasSecondary: Bool
    let recipeId: String?
    let lutId: String?
    let missionId: String?
    let missionTitle: String?
    let locationTag: String?
    let styleCategory: String
    let width: Int
    let height: Int
    let fileSizeBytes: Int
    let histogram: [Int]
    let dominantColors: [String]
    let critiqueScore: Int
    let critiqueSummary: String
    let googlePhotosStatus: String
    let imageContentType: String
    let imagePath: String
    let secondaryPath: String?
    let rawPath: String?
    let dngMetadata: DngMetadata?
    let metadata: RichPhotoMetadata?

    private var meaningfulLocation: String? {
        guard let raw = locationTag?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else { return nil }
        if raw.localizedCaseInsensitiveCompare("Sem localização") == .orderedSame { return nil }
        if raw.localizedCaseInsensitiveCompare("Sem local") == .orderedSame { return nil }
        return raw
    }

    var title: String {
        if let mission = missionTitle?.trimmingCharacters(in: .whitespacesAndNewlines), !mission.isEmpty { return mission }
        if let location = meaningfulLocation { return location }
        return "Captura · \(equiv35mm)mm"
    }

    var subtitle: String { "\(meaningfulLocation ?? "Sem localização") · \(deviceName)" }
    var cardLocation: String { meaningfulLocation ?? deviceName }
    var recipeReference: String { recipeId ?? lutId ?? "sensor_dng_neutral" }
    var thumbnailDataKey: String { "\(id)-\(sha256.prefix(12))-primary" }
    var previewDataKey: String { "\(id)-\(sha256.prefix(12))-primary-preview" }
    var secondaryDataKey: String { "\(id)-\(sha256.prefix(12))-secondary-preview" }
    var exifLine: String {
        "f/\(Format.fixed(aperture, decimals: 1)) · \(Format.shutterSpeed(shutterSpeedSec)) · ISO \(iso)"
    }
    var extensionForImage: String {
        if imageContentType.contains("png") { return "png" }
        if imageContentType.contains("heic") { return "heic" }
        return "jpg"
    }
}

struct CapturesResponse: Codable {
    let captures: [Capture]
    let total: Int
    let depthExampleCaptureId: String?
}

struct CaptureFilters {
    var lens = "all"
    var format = "all"
    var style = "all"
    var recipe = "all"
    var query = ""

    var queryItems: [URLQueryItem] {
        var items: [URLQueryItem] = []
        if lens != "all" {
            if lens == "dual" {
                items.append(URLQueryItem(name: "dual", value: "1"))
            } else {
                items.append(URLQueryItem(name: "lens", value: lens))
            }
        }
        if format != "all" { items.append(URLQueryItem(name: "format", value: format)) }
        if style != "all" { items.append(URLQueryItem(name: "style", value: style)) }
        if recipe != "all" { items.append(URLQueryItem(name: "recipe", value: recipe)) }
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if !q.isEmpty { items.append(URLQueryItem(name: "q", value: q)) }
        return items
    }

    var hasActiveFilters: Bool {
        lens != "all" || format != "all" || style != "all" || recipe != "all" ||
            !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }
}

// MARK: - RAW engine

struct RawDevelopRequest: Codable {
    let captureId: String
    let recipeId: String
    let adjustments: RawAdjustments
    let width: Int
    let height: Int
}

struct ProcessStats: Codable {
    let width: Int
    let height: Int
    let pixelCount: Int
    let processingMs: Double
    let lumaHistogram: [Int]
    let redHistogram: [Int]
    let greenHistogram: [Int]
    let blueHistogram: [Int]
    let clippedHighlightsPct: Double
    let crushedShadowsPct: Double
    let meanLuma: Double
}

struct RawDevelopResponse: Codable {
    let captureId: String?
    let recipeId: String?
    let contentType: String
    let previewBase64: String
    let stats: ProcessStats
}

struct BokehSettings {
    var focus: Double = 25
    var focusBand: Double = 6
    var radius: Double = 20
    var nearIsWhite: Bool = false

    var queryItems: [URLQueryItem] {
        [
            URLQueryItem(name: "focus", value: Format.fixed(focus / 100, decimals: 4)),
            URLQueryItem(name: "focusBand", value: Format.fixed(focusBand / 100, decimals: 4)),
            URLQueryItem(name: "radius", value: String(Int(radius.rounded()))),
            URLQueryItem(name: "nearIsWhite", value: nearIsWhite ? "true" : "false"),
        ]
    }
}

// MARK: - Analysis

struct SuggestedAdjustments: Codable, Equatable {
    let exposureEv: Double
    let highlights: Double
    let shadows: Double
    let contrast: Double
    let tempShift: Double
    let tintShift: Double
    let saturation: Double
    let clarity: Double
    let grainAmount: Double
    let halation: Double
    let vignette: Double

    var summary: String {
        var parts = ["EV \(Format.signed(exposureEv, decimals: 1))"]
        let fields: [(Double, String, Bool)] = [
            (highlights, "Altas", true),
            (shadows, "Sombras", true),
            (contrast, "Contraste", true),
            (tempShift, "Temp", true),
            (tintShift, "Tint", true),
            (saturation, "Sat", true),
            (clarity, "Claridade", true),
            (grainAmount, "Grão", false),
            (halation, "Halation", false),
            (vignette, "Vinheta", true),
        ]
        for (value, label, signed) in fields where value != 0 {
            let rounded = Int(value.rounded())
            if signed && rounded > 0 {
                parts.append("\(label) +\(rounded)")
            } else {
                parts.append("\(label) \(rounded)")
            }
        }
        if parts.count == 1 && exposureEv == 0 { return "Sem ajustes corretivos — a imagem já está equilibrada." }
        return parts.joined(separator: " · ")
    }
}

struct ImageStats: Codable {
    let width: Int
    let height: Int
    let meanLuma: Double
    let meanR: Double
    let meanG: Double
    let meanB: Double
    let lumaStdDev: Double
    let contrast: Double
    let lumaP05: Double
    let lumaP95: Double
    let highlightClippingPct: Double
    let shadowCrushingPct: Double
    let saturation: Double
    let sharpness: Double
    let sharpnessScore: Double
    let noise: Double
    let colorCast: String
    let colorCastStrength: Double
    let estimatedTempK: Int
    let lumaHistogram: [Int]

    var castLabel: String {
        switch colorCast {
        case "neutral": return "Neutro"
        case "warm": return "Quente"
        case "cool": return "Frio"
        case "green": return "Verde"
        case "magenta": return "Magenta"
        default: return "—"
        }
    }
}

struct AnalysisReport: Codable {
    let captureId: String
    let score: Int
    let verdict: String
    let strengths: [String]
    let improvements: [String]
    let quickTips: [String]
    let suggestedAdjustments: SuggestedAdjustments
    let imageStats: ImageStats
    let elapsedMs: Double
}

// MARK: - Bridge

struct BridgeRunRecord: Codable {
    let timestamp: String
    let mode: String
    let dryRun: Bool
    let processedCount: Int
    let captureIds: [String]?
    let copiedFiles: [String]?
    let skippedFiles: [String]?
    let message: String
}

struct BridgeStatus: Codable {
    let mode: String
    let revelaInboxDir: String
    let revelaUrl: String
    let rcloneRemote: String
    let albumName: String
    let hasOauthCredentials: Bool
    let pendingCount: Int
    let syncedCount: Int
    let recentRuns: [BridgeRunRecord]
}

struct BridgeConfigUpdate: Codable {
    let mode: String
    let rcloneRemote: String
    let albumName: String
}

struct BridgeRunRequest: Codable {
    let dryRun: Bool
}

struct BridgeRunResponse: Codable {
    let run: BridgeRunRecord
    let status: BridgeStatus
}

// MARK: - Pairing

struct PairSecretResponse: Codable {
    let secret: String
    let expiresAt: String
    let expiresInSec: Int?
    let uri: String
}

struct PairPending: Codable {
    let requestId: String?
    let id: String?
    let device: String?
    let deviceName: String?
    let platform: String?
    let code: String?

    var claimId: String { requestId ?? id ?? "" }
    var rowID: String { "\(claimId)-\(code ?? "")" }
    var displayName: String { device ?? deviceName ?? "Dispositivo" }
    var displayPlatform: String { platform ?? "android" }
}

struct PairPendingResponse: Codable {
    let pending: [PairPending]
}

struct PairedDevice: Codable {
    let createdAt: String?
    let id: String
    let lastSeenAt: String?
    let name: String
    let platform: String?
    let role: String
}

struct PairedDevicesResponse: Codable {
    let devices: [PairedDevice]
}

// MARK: - Suite manifest

struct SuiteManifest: Codable {
    let suite: String?
    let app: String
    let displayName: String
    let version: String
    let capabilities: [String]
    let license: String
}

// MARK: - General

enum ViewMode: String, CaseIterable {
    case primary
    case secondary
    case developed
    case bokeh
}

struct ToastMessage: Identifiable, Equatable {
    let id = UUID()
    let text: String
    let icon: String
}

struct APIError: LocalizedError {
    let status: Int
    let message: String
    var errorDescription: String? { message }
}
