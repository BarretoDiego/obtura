import SwiftUI

struct MetadataCard: View {
    let capture: Capture

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                SectionLabel("METADADOS COMPLETOS (EXIF · ÓTICA · GPS/SOLAR · IPTC)")
                Spacer()
                Text("\(capture.format.uppercased()) · \(Format.bytes(Int64(capture.fileSizeBytes)))")
                    .font(.mono(9.5, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
            }
            exifGrid
            if let metadata = capture.metadata {
                VStack(spacing: 6) {
                    MetadataDisclosure(title: "Câmera & Sensor", systemImage: "camera", items: cameraItems(metadata))
                    MetadataDisclosure(title: "Óptica & Exposição", systemImage: "camera.aperture", items: opticsItems(metadata))
                    MetadataDisclosure(title: "Localização & Ambiente", systemImage: "location", items: locationItems(metadata))
                    MetadataDisclosure(title: "IPTC & Imagem", systemImage: "tag", items: iptcItems(metadata))
                }
                if !metadata.keywords.isEmpty {
                    FlowLayout(spacing: 5) {
                        ForEach(Array(metadata.keywords.enumerated()), id: \.offset) { _, keyword in
                            Text("#\(keyword)")
                                .font(.mono(9.5, weight: .medium))
                                .foregroundStyle(Theme.cyan)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 3)
                                .background(
                                    RoundedRectangle(cornerRadius: 5, style: .continuous)
                                        .fill(Theme.cyan.opacity(0.10))
                                )
                        }
                    }
                }
                if !metadata.fieldNotes.isEmpty {
                    Text(metadata.fieldNotes)
                        .font(.system(size: 11))
                        .foregroundStyle(Theme.textSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .inspectorCard()
    }

    private var dngInfo: String {
        if let dng = capture.dngMetadata { return dng.summary }
        return capture.hasRaw ? "TIFF/DNG válido" : "Somente JPEG"
    }

    private var focusLabel: String {
        capture.focusDistanceMeters >= 50
            ? "∞ Hiperfocal"
            : "\(Format.fixed(capture.focusDistanceMeters, decimals: 1))m"
    }

    private var exifItems: [(String, String)] {
        [
            ("Lente", "\(capture.lensId) (\(capture.equiv35mm)mm)"),
            ("Abertura", "f/\(Format.fixed(capture.aperture, decimals: 1))"),
            ("Obturador", Format.shutterSpeed(capture.shutterSpeedSec)),
            ("ISO", "\(capture.iso)"),
            ("Balanço WB", "\(capture.whiteBalanceKelvin)K"),
            ("Foco MF/AF", focusLabel),
            ("Comp. EV", "\(Format.signed(capture.evCompensation, decimals: 1)) EV"),
            ("Resolução", "\(capture.width)×\(capture.height)"),
            ("Cabeçalho DNG", dngInfo),
            ("Ponte Status", capture.googlePhotosStatus.isEmpty ? "pending" : capture.googlePhotosStatus),
        ]
    }

    private var exifGrid: some View {
        let columns = [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)]
        return LazyVGrid(columns: columns, alignment: .leading, spacing: 7) {
            ForEach(Array(exifItems.enumerated()), id: \.offset) { _, item in
                VStack(alignment: .leading, spacing: 1.5) {
                    Text(item.0.uppercased())
                        .font(.system(size: 8, weight: .semibold))
                        .tracking(0.5)
                        .foregroundStyle(Theme.textMuted)
                        .lineLimit(1)
                    Text(item.1)
                        .font(.system(size: 10.5, weight: .medium))
                        .foregroundStyle(Theme.textPrimary)
                        .monospacedDigit()
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(9)
        .background(
            RoundedRectangle(cornerRadius: 9, style: .continuous)
                .fill(Theme.obsidian.opacity(0.65))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 9, style: .continuous)
                .stroke(Theme.hairline, lineWidth: 0.8)
        )
    }

    private func cameraItems(_ m: RichPhotoMetadata) -> [(String, String)] {
        [
            ("Câmera", "\(m.cameraMake) \(m.cameraModel)"),
            ("Lente Física", m.lensModel),
            ("Sensor", m.sensorSize),
            ("Resolução", "\(Format.fixed(m.megapixels, decimals: 1)) MP"),
            ("Profundidade", m.bitDepth),
            ("Espaço de Cor", m.colorSpace),
            ("OIS Estabilizador", m.oisActive ? "Ativo" : "Inativo"),
            ("Camera2 API", m.hardwareLevel),
        ]
    }

    private func opticsItems(_ m: RichPhotoMetadata) -> [(String, String)] {
        [
            ("Focal Real / 35mm", "\(Format.fixed(m.physicalFocalMm, decimals: 1))mm (\(capture.equiv35mm)mm)"),
            ("Luminância EV100", "\(Format.fixed(m.ev100, decimals: 1)) EV"),
            ("Fotometria", m.meteringMode),
            ("Modo de Foco", m.focusMode),
            ("Faixa de Nitidez (DoF)", "\(Format.fixed(m.dofNearMeters, decimals: 1))m → \(m.dofFarMeters)"),
            ("Hiperfocal", "\(Format.fixed(m.hyperfocalMeters, decimals: 1))m"),
            ("Bracketing", m.bracketingMode),
            ("Delta Dual-Cam", m.dualSyncDeltaMs.map { "\($0) ms" } ?? "Single-Cam"),
        ]
    }

    private func locationItems(_ m: RichPhotoMetadata) -> [(String, String)] {
        let gps: String
        if let lat = m.latitude, let lon = m.longitude {
            gps = "\(Format.fixed(lat, decimals: 5)), \(Format.fixed(lon, decimals: 5))"
        } else {
            gps = "—"
        }
        let altitude = m.altitudeMeters.map { "\(Int($0.rounded())) m" } ?? "—"
        return [
            ("Spot", m.spotName),
            ("Bairro / Cidade", "\(m.neighborhood) · \(m.city)/\(m.state)"),
            ("Coordenadas GPS", gps),
            ("Altitude", altitude),
            ("Bússola", "\(Int(m.compassHeadingDeg.rounded()))° \(m.compassCardinal)"),
            ("Inclinação / Nível", "Pitch \(Format.fixed(m.pitchDeg, decimals: 1))° · Roll \(Format.fixed(m.rollDeg, decimals: 1))°"),
            ("Contexto", m.transportContext),
            ("Fase Solar", "\(m.solarPhase) (\(Format.fixed(m.solarElevationDeg, decimals: 1))°)"),
            ("Atmosfera / Clima", m.weatherAtmosphere),
        ]
    }

    private func iptcItems(_ m: RichPhotoMetadata) -> [(String, String)] {
        [
            ("Harmonia Cromática", m.colorHarmony),
            ("Range Dinâmico", "\(Format.fixed(m.dynamicRangeStops, decimals: 1)) stops"),
            ("Nitidez Foco", "\(m.focusSharpnessScore)/100"),
            ("Clipping / Crush", "\(Format.fixed(m.clippedHighlightsPct, decimals: 1))% / \(Format.fixed(m.crushedShadowsPct, decimals: 1))%"),
        ]
    }
}

struct MetadataDisclosure: View {
    let title: String
    let systemImage: String
    let items: [(String, String)]
    @State private var expanded = false

    var body: some View {
        VStack(spacing: 0) {
            Button {
                withAnimation(.easeInOut(duration: 0.18)) { expanded.toggle() }
            } label: {
                HStack(spacing: 7) {
                    Image(systemName: systemImage)
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(Theme.textMuted)
                        .frame(width: 14)
                    Text(title)
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(Theme.textPrimary)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(Theme.textMuted)
                        .rotationEffect(.degrees(expanded ? 90 : 0))
                }
                .padding(.horizontal, 9)
                .padding(.vertical, 8)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if expanded {
                VStack(alignment: .leading, spacing: 0) {
                    Hairline()
                    MetaKVGrid(items: items)
                        .padding(10)
                }
            }
        }
        .background(
            RoundedRectangle(cornerRadius: 9, style: .continuous)
                .fill(Theme.obsidian.opacity(0.55))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 9, style: .continuous)
                .stroke(Theme.hairline, lineWidth: 0.8)
        )
    }
}
