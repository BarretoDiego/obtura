import AppKit
import SwiftUI
import ImageIO

@MainActor
final class ImageStore {
    static let shared = ImageStore()

    private let cache = NSCache<NSString, NSImage>()
    private var inFlight: [String: Task<NSImage?, Never>] = [:]
    private let diskDirectory: URL

    private init() {
        cache.countLimit = 320
        cache.totalCostLimit = 320 * 1024 * 1024
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        diskDirectory = caches.appendingPathComponent("org.selfstream.obtura/images", isDirectory: true)
        try? FileManager.default.createDirectory(at: diskDirectory, withIntermediateDirectories: true)
    }

    func image(url: URL, dataKey: String, maxPixel: Int) async -> NSImage? {
        let memoryKey = "\(dataKey)@\(maxPixel)"
        if let cached = cache.object(forKey: memoryKey as NSString) { return cached }
        if let running = inFlight[memoryKey] { return await running.value }

        let task = Task<NSImage?, Never> { [weak self] in
            guard let self else { return nil }
            guard let data = await self.loadData(url: url, dataKey: dataKey) else { return nil }
            let downsampled = await Task.detached(priority: .userInitiated) {
                Self.downsample(data: data, maxPixel: maxPixel)
            }.value
            if let downsampled {
                let cost = Int(downsampled.size.width * downsampled.size.height * 4)
                self.cache.setObject(downsampled, forKey: memoryKey as NSString, cost: cost)
            }
            return downsampled
        }
        inFlight[memoryKey] = task
        let result = await task.value
        inFlight[memoryKey] = nil
        return result
    }

    private func loadData(url: URL, dataKey: String) async -> Data? {
        let safeName = dataKey.map { ch -> String in
            if ch.isLetter || ch.isNumber || ch == "-" || ch == "_" { return String(ch) }
            return "_"
        }.joined()
        let fileURL = diskDirectory.appendingPathComponent(safeName + ".bin")
        if let cached = try? Data(contentsOf: fileURL), !cached.isEmpty {
            return cached
        }
        do {
            let (data, response) = try await URLSession.shared.data(from: url)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200, !data.isEmpty else {
                return nil
            }
            try? data.write(to: fileURL, options: .atomic)
            return data
        } catch {
            return nil
        }
    }

    nonisolated static func downsample(data: Data, maxPixel: Int) -> NSImage? {
        let sourceOptions = [kCGImageSourceShouldCache: false] as CFDictionary
        guard let source = CGImageSourceCreateWithData(data as CFData, sourceOptions) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
        ]
        guard let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
            return nil
        }
        return NSImage(cgImage: cgImage, size: NSSize(width: cgImage.width, height: cgImage.height))
    }
}

struct RemoteImage: View {
    let url: URL
    let dataKey: String
    let maxPixel: Int
    var contentMode: ContentMode = .fill

    @State private var image: NSImage?
    @State private var failed = false

    var body: some View {
        ZStack {
            if let image {
                Image(nsImage: image)
                    .resizable()
                    .aspectRatio(contentMode: contentMode)
            } else if failed {
                Image(systemName: "photo")
                    .font(.system(size: 22, weight: .regular))
                    .foregroundStyle(Theme.textMuted)
            } else {
                ProgressView()
                    .controlSize(.small)
                    .tint(Theme.amber)
            }
        }
        .task(id: "\(dataKey)@\(maxPixel)") {
            image = nil
            failed = false
            let loaded = await ImageStore.shared.image(url: url, dataKey: dataKey, maxPixel: maxPixel)
            if Task.isCancelled { return }
            image = loaded
            failed = loaded == nil
        }
    }
}
