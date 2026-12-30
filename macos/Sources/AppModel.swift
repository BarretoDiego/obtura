import AppKit
import Combine
import Foundation
import SwiftUI
import UniformTypeIdentifiers

struct BridgeModeOption: Identifiable {
    let id: String
    let title: String
}

enum CaptureExportKind {
    case original
    case raw
    case xmp
    case developedPNG
    case bokehPNG
}

@MainActor
final class AppModel: ObservableObject {
    let api = ObturaAPI()
    private let sse = SSEClient()
    private var serverProcess: Process?
    private var serverLogHandle: FileHandle?

    // Connection
    @Published var serverReady = false
    @Published var serverError: String?
    @Published var manifest: SuiteManifest?
    @Published var sseOnline = false
    @Published var sseAttempted = false

    // Library
    @Published var captures: [Capture] = []
    @Published var recipes: [FilmRecipe] = []
    @Published var depthExampleCaptureId: String?
    @Published var bridgeStatus: BridgeStatus?
    @Published var isLoadingCaptures = false

    // Filters
    @Published var searchQuery = ""
    @Published var filterLens = "all"
    @Published var filterFormat = "all"
    @Published var filterStyle = "all"
    @Published var filterRecipe = "all"

    // Selection & RAW editor
    @Published var selectedCaptureId: String?
    @Published var viewMode: ViewMode = .primary
    @Published var selectedRecipeId = "sensor_dng_neutral"
    @Published var adjustments = RawAdjustments()
    @Published var developedImage: NSImage?
    @Published var developedPNG: Data?
    @Published var developedStats: ProcessStats?
    @Published var isDeveloping = false
    @Published var developError: String?
    @Published var isSavingRecipe = false

    // Analysis
    @Published var analysisByCapture: [String: AnalysisReport] = [:]
    @Published var analysisLoadingId: String?
    @Published var analysisErrorByCapture: [String: String] = [:]

    // Depth bokeh
    @Published var depthMapData: Data?
    @Published var depthMapName = ""
    @Published var depthFocus: Double = 25
    @Published var depthBand: Double = 6
    @Published var depthRadius: Double = 20
    @Published var depthNearWhite = false
    @Published var bokehImage: NSImage?
    @Published var bokehPNG: Data?
    @Published var bokehStatus = ""
    @Published var bokehError: String?
    @Published var isBokehRunning = false

    // UI
    @Published var showPairingSheet = false
    @Published var showBridgeSheet = false
    @Published var toast: ToastMessage?

    // Pairing
    @Published var pairSecret: PairSecretResponse?
    @Published var pairPending: [PairPending] = []
    @Published var pairedDevices: [PairedDevice] = []
    @Published var pairError: String?
    @Published var isPairBusy = false

    // Bridge form
    @Published var bridgeMode = "disabled"
    @Published var bridgeRcloneRemote = ""
    @Published var bridgeAlbumName = "Obtura"
    @Published var isBridgeBusy = false
    @Published var bridgeError: String?

    static let bridgeModeOptions: [BridgeModeOption] = [
        BridgeModeOption(id: "disabled", title: "disabled — Desativada"),
        BridgeModeOption(id: "dry-run", title: "dry-run — Simulação segura (sem rede externa)"),
        BridgeModeOption(id: "revela", title: "revela — Copiar para Inbox do Revela Photos"),
        BridgeModeOption(id: "rclone", title: "rclone — Remoto rclone Google Fotos"),
        BridgeModeOption(id: "oauth", title: "oauth — API OAuth Google Fotos"),
    ]

    // Tasks
    private var bootstrapped = false
    private var searchTask: Task<Void, Never>?
    private var capturesToken = UUID()
    private var developTask: Task<Void, Never>?
    private var developToken = UUID()
    private var bokehTask: Task<Void, Never>?
    private var bokehToken = UUID()
    private var pairPollTask: Task<Void, Never>?
    private var toastTask: Task<Void, Never>?

    // MARK: - Computed

    var selectedCapture: Capture? {
        guard let id = selectedCaptureId else { return nil }
        return captures.first { $0.id == id }
    }

    var currentFilters: CaptureFilters {
        CaptureFilters(lens: filterLens, format: filterFormat, style: filterStyle, recipe: filterRecipe, query: searchQuery)
    }

    var hasActiveFilters: Bool { currentFilters.hasActiveFilters }

    var activeFilterSummary: String {
        var parts: [String] = []
        if filterLens != "all" {
            switch filterLens {
            case "dual": parts.append("Dual-Cam")
            case "24mm": parts.append("1× 24mm")
            case "13mm": parts.append("0.6× 13mm")
            case "69mm": parts.append("3× 69mm")
            default: parts.append(filterLens)
            }
        }
        if filterFormat != "all" { parts.append(filterFormat.uppercased()) }
        if filterStyle != "all" {
            let labels = ["street": "Rua SP", "night": "Noturna", "architecture": "Arquitetura", "trail": "Trilhas", "beach": "Praia"]
            parts.append(labels[filterStyle] ?? filterStyle.capitalized)
        }
        if filterRecipe != "all" {
            if let recipe = recipes.first(where: { $0.id == filterRecipe }) {
                parts.append(recipe.shortCode)
            } else {
                parts.append(filterRecipe)
            }
        }
        let query = searchQuery.trimmingCharacters(in: .whitespacesAndNewlines)
        if !query.isEmpty { parts.append("“\(query)”") }
        if parts.isEmpty { return "Sincronização em tempo real via SSE · selecione uma captura para inspecionar" }
        return parts.joined(separator: " · ")
    }

    var activeFilterDescription: String { activeFilterSummary }

    var selectedRecipe: FilmRecipe? {
        recipes.first { $0.id == selectedRecipeId }
    }

    // MARK: - Lifecycle

    func bootstrap() async {
        if bootstrapped && serverReady { return }
        bootstrapped = true
        await ensureServer()
        guard serverReady else { return }
        connectSSE()
        await loadManifest()
        await loadRecipes()
        await loadBridgeStatus(populateForm: true)
        await loadCaptures()
    }

    func refreshAll() async {
        if !serverReady {
            await bootstrap()
            return
        }
        await loadManifest()
        await loadRecipes()
        await loadBridgeStatus(populateForm: showBridgeSheet)
        await loadCaptures()
    }

    func retryBootstrap() async {
        serverError = nil
        serverReady = false
        await ensureServer()
        guard serverReady else { return }
        bootstrapped = true
        connectSSE()
        await loadManifest()
        await loadRecipes()
        await loadBridgeStatus(populateForm: true)
        await loadCaptures()
    }

    func shutdown() {
        stopPairPolling()
        searchTask?.cancel()
        developTask?.cancel()
        bokehTask?.cancel()
        toastTask?.cancel()
        sse.disconnect()
        if let process = serverProcess, process.isRunning {
            process.terminate()
        }
        serverProcess = nil
        try? serverLogHandle?.close()
        serverLogHandle = nil
    }

    // MARK: - Companion bootstrap

    private func ensureServer() async {
        if await api.isHealthy() {
            serverReady = true
            serverError = nil
            return
        }
        guard let resources = Bundle.main.resourceURL else {
            serverError = "Recursos do app não encontrados."
            return
        }
        let binary = resources.appendingPathComponent("obtura-server")
        guard FileManager.default.isExecutableFile(atPath: binary.path) else {
            serverError = "O Companion embutido (obtura-server) não foi encontrado no app."
            return
        }

        let fileManager = FileManager.default
        let support = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Library/Application Support")
        let obturaSupport = support.appendingPathComponent("Obtura", isDirectory: true)
        let logs = fileManager.urls(for: .libraryDirectory, in: .userDomainMask).first?
            .appendingPathComponent("Logs/Obtura", isDirectory: true)
            ?? obturaSupport.appendingPathComponent("logs", isDirectory: true)
        try? fileManager.createDirectory(at: obturaSupport, withIntermediateDirectories: true)
        try? fileManager.createDirectory(at: logs, withIntermediateDirectories: true)

        var env = ProcessInfo.processInfo.environment
        let envDataDir = env["OBTURA_DATA_DIR"]?.trimmingCharacters(in: .whitespacesAndNewlines)
        let dataDir = (envDataDir?.isEmpty == false ? envDataDir! : obturaSupport.appendingPathComponent("data").path)
        try? fileManager.createDirectory(atPath: dataDir, withIntermediateDirectories: true)
        env["OBTURA_DATA_DIR"] = dataDir
        env["OBTURA_WEB_DIR"] = resources.appendingPathComponent("web").path
        if env["OBTURA_BIND"]?.isEmpty ?? true { env["OBTURA_BIND"] = "127.0.0.1:4600" }
        if env["DEMO_MODE"]?.isEmpty ?? true { env["DEMO_MODE"] = "0" }

        if env["OBTURA_PUBLIC_URLS"]?.isEmpty ?? true {
            let storedURL = obturaSupport.appendingPathComponent("public_url")
            if let stored = try? String(contentsOf: storedURL, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines),
               !stored.isEmpty {
                env["OBTURA_PUBLIC_URLS"] = stored
            }
        }

        let logURL = logs.appendingPathComponent("companion.log")
        if !fileManager.fileExists(atPath: logURL.path) {
            fileManager.createFile(atPath: logURL.path, contents: nil)
        }
        let logHandle = try? FileHandle(forWritingTo: logURL)
        _ = try? logHandle?.seekToEnd()

        let process = Process()
        process.executableURL = binary
        process.environment = env
        process.currentDirectoryURL = obturaSupport
        process.standardOutput = logHandle
        process.standardError = logHandle

        do {
            try process.run()
        } catch {
            serverError = "Não foi possível iniciar o Companion: \(error.localizedDescription)"
            try? logHandle?.close()
            return
        }
        serverProcess = process
        serverLogHandle = logHandle

        for _ in 0..<48 {
            if await api.isHealthy() {
                serverReady = true
                serverError = nil
                return
            }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
        serverError = "O Companion não respondeu em 127.0.0.1:4600. Verifique o log em \(logURL.path)."
    }

    // MARK: - SSE

    private func connectSSE() {
        sse.connect(
            onEvent: { [weak self] event, payload in
                self?.handleSSEEvent(event, payload: payload)
            },
            onState: { [weak self] online in
                self?.sseAttempted = true
                self?.sseOnline = online
            }
        )
    }

    private func handleSSEEvent(_ event: String, payload: String) {
        switch event {
        case "connected":
            sseAttempted = true
            sseOnline = true
        case "capture_created":
            showToast("Nova captura recebida via malha!", icon: "camera.aperture")
            var newID: String?
            if let data = payload.data(using: .utf8),
               let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                newID = json["captureId"] as? String
            }
            Task { [weak self] in
                guard let self else { return }
                await self.loadCaptures()
                if let newID, self.captures.contains(where: { $0.id == newID }) {
                    self.selectCapture(newID)
                }
            }
        case "recipe_updated":
            Task { [weak self] in await self?.loadRecipes() }
        case "bridge_updated":
            Task { [weak self] in await self?.loadBridgeStatus(populateForm: false) }
        default:
            break
        }
    }

    // MARK: - Loading

    func loadManifest() async {
        if let value = try? await api.manifest() {
            manifest = value
        }
    }

    func loadRecipes() async {
        do {
            let response = try await api.recipes()
            recipes = response.recipes
            if !recipes.contains(where: { $0.id == selectedRecipeId }),
               recipes.contains(where: { $0.id == "sensor_dng_neutral" }) {
                selectedRecipeId = "sensor_dng_neutral"
            }
        } catch {
            // Mantém a lista anterior; o erro de servidor já aparece no carregamento principal.
        }
    }

    func loadCaptures() async {
        let token = UUID()
        capturesToken = token
        isLoadingCaptures = true
        let filters = currentFilters
        do {
            let response = try await api.captures(filters: filters)
            guard token == capturesToken else { return }
            captures = response.captures
            depthExampleCaptureId = response.depthExampleCaptureId
            if let selected = selectedCaptureId, captures.contains(where: { $0.id == selected }) {
                // Mantém a captura selecionada.
            } else if let first = captures.first {
                selectCapture(first.id)
            } else {
                clearSelection()
            }
        } catch {
            guard token == capturesToken else { return }
            showToast("Não foi possível carregar as capturas: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
        if token == capturesToken { isLoadingCaptures = false }
    }

    func loadBridgeStatus(populateForm: Bool) async {
        do {
            let status = try await api.bridgeStatus()
            bridgeStatus = status
            if populateForm {
                bridgeMode = status.mode
                bridgeRcloneRemote = status.rcloneRemote
                bridgeAlbumName = status.albumName
            }
            bridgeError = nil
        } catch {
            if populateForm { bridgeError = error.localizedDescription }
        }
    }

    // MARK: - Filters

    func setLens(_ value: String) {
        guard filterLens != value else { return }
        filterLens = value
        Task { [weak self] in await self?.loadCaptures() }
    }

    func setFormat(_ value: String) {
        guard filterFormat != value else { return }
        filterFormat = value
        Task { [weak self] in await self?.loadCaptures() }
    }

    func setStyle(_ value: String) {
        guard filterStyle != value else { return }
        filterStyle = value
        Task { [weak self] in await self?.loadCaptures() }
    }

    func setFilterRecipe(_ value: String) {
        guard filterRecipe != value else { return }
        filterRecipe = value
        Task { [weak self] in await self?.loadCaptures() }
    }

    func searchChanged() {
        searchTask?.cancel()
        searchTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 180_000_000)
            guard !Task.isCancelled else { return }
            await self?.loadCaptures()
        }
    }

    func clearFilters() {
        searchTask?.cancel()
        filterLens = "all"
        filterFormat = "all"
        filterStyle = "all"
        filterRecipe = "all"
        searchQuery = ""
        Task { [weak self] in await self?.loadCaptures() }
    }

    // MARK: - Selection & editor

    func selectCapture(_ id: String) {
        selectedCaptureId = id
        viewMode = .primary
        developedImage = nil
        developedPNG = nil
        developedStats = nil
        developError = nil
        isDeveloping = false
        developTask?.cancel()
        developToken = UUID()
        resetDepthForCapture()

        guard let capture = captures.first(where: { $0.id == id }) else { return }
        if let recipe = recipes.first(where: { $0.id == capture.recipeReference }) {
            selectedRecipeId = recipe.id
            adjustments = recipe.adjustments
        } else {
            selectedRecipeId = "sensor_dng_neutral"
            adjustments = RawAdjustments()
        }
    }

    func clearSelection() {
        selectedCaptureId = nil
        viewMode = .primary
        developedImage = nil
        developedPNG = nil
        developedStats = nil
        developError = nil
        isDeveloping = false
        developTask?.cancel()
        developToken = UUID()
        resetDepthForCapture()
        analysisLoadingId = nil
    }

    func selectAdjacent(_ delta: Int) {
        guard !captures.isEmpty else { return }
        guard let id = selectedCaptureId, let index = captures.firstIndex(where: { $0.id == id }) else {
            if let first = captures.first { selectCapture(first.id) }
            return
        }
        let next = max(0, min(captures.count - 1, index + delta))
        if next != index { selectCapture(captures[next].id) }
    }

    // MARK: - RAW development

    func selectRecipe(_ id: String) {
        guard let recipe = recipes.first(where: { $0.id == id }) else { return }
        selectedRecipeId = id
        adjustments = recipe.adjustments
        runDevelopNow()
    }

    func resetDevelop() {
        if let neutral = recipes.first(where: { $0.id == "sensor_dng_neutral" }) {
            selectedRecipeId = neutral.id
            adjustments = neutral.adjustments
        } else {
            selectedRecipeId = "sensor_dng_neutral"
            adjustments = RawAdjustments()
        }
        runDevelopNow()
    }

    func updateAdjustments(_ mutate: (inout RawAdjustments) -> Void) {
        var copy = adjustments
        mutate(&copy)
        adjustments = copy
        scheduleDevelop()
    }

    func scheduleDevelop() {
        developTask?.cancel()
        developTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 150_000_000)
            guard !Task.isCancelled else { return }
            await self?.runDevelop()
        }
    }

    func runDevelopNow() {
        developTask?.cancel()
        developTask = Task { [weak self] in await self?.runDevelop() }
    }

    func runDevelop() async {
        guard let capture = selectedCapture else { return }
        let captureId = capture.id
        let token = UUID()
        developToken = token
        isDeveloping = true
        developError = nil
        let request = RawDevelopRequest(
            captureId: captureId,
            recipeId: selectedRecipeId,
            adjustments: adjustments,
            width: 640,
            height: 426
        )
        do {
            let response = try await api.develop(request)
            guard token == developToken, selectedCaptureId == captureId else { return }
            if let data = Data(base64Encoded: response.previewBase64), let image = NSImage(data: data) {
                developedImage = image
                developedPNG = data
                developedStats = response.stats
                viewMode = .developed
            } else {
                developError = "Prévia inválida recebida do motor RAW."
            }
        } catch {
            guard token == developToken, selectedCaptureId == captureId else { return }
            developError = error.localizedDescription
            showToast("Erro no Motor RAW: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
        if token == developToken { isDeveloping = false }
    }

    func saveCustomRecipe(named rawName: String) async {
        let name = rawName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty, !isSavingRecipe else { return }
        isSavingRecipe = true
        defer { isSavingRecipe = false }
        let request = SaveRecipeRequest(
            name: name,
            shortCode: Format.shortCode(from: name),
            inspiredBy: "Custom Darkroom Obtura",
            category: "custom",
            description: "Receita personalizada criada no Darkroom nativo.",
            bestFor: "Uso personalizado",
            swatches: ["#090A0C", "#F5A623", "#38BDF8", "#E5484D"],
            adjustments: adjustments
        )
        do {
            let response = try await api.saveRecipe(request)
            await loadRecipes()
            selectedRecipeId = response.recipe.id
            showToast("Receita “\(name)” salva no servidor", icon: "checkmark.circle.fill")
        } catch {
            showToast("Falha ao salvar receita: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
    }

    // MARK: - Analysis

    func runAnalysisNow() {
        Task { [weak self] in await self?.runAnalysis() }
    }

    func runAnalysis() async {
        guard let capture = selectedCapture, analysisLoadingId == nil else { return }
        let id = capture.id
        analysisLoadingId = id
        analysisErrorByCapture[id] = nil
        do {
            let report = try await api.analyze(captureId: id)
            analysisByCapture[id] = report
        } catch {
            analysisErrorByCapture[id] = "Não foi possível analisar a foto: \(error.localizedDescription)"
        }
        if analysisLoadingId == id { analysisLoadingId = nil }
    }

    func applySuggestedAdjustments() {
        guard let capture = selectedCapture, let report = analysisByCapture[capture.id] else { return }
        var copy = adjustments
        copy.applySuggested(report.suggestedAdjustments)
        adjustments = copy
        showToast("Ajustes sugeridos carregados no editor RAW", icon: "wand.and.stars")
        runDevelopNow()
    }

    // MARK: - Depth bokeh

    func pickDepthMap() {
        let panel = NSOpenPanel()
        panel.title = "Selecionar mapa de profundidade"
        panel.message = "Escolha um PNG em escala de cinza alinhado à foto primária (até 16 MiB)."
        panel.allowedContentTypes = [.png]
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            let data = try Data(contentsOf: url)
            guard data.count <= 16 * 1024 * 1024 else {
                bokehError = "O mapa precisa ter até 16 MiB."
                return
            }
            depthMapData = data
            depthMapName = url.lastPathComponent
            bokehError = nil
            clearBokehResult()
        } catch {
            bokehError = "Não foi possível ler o mapa: \(error.localizedDescription)"
        }
    }

    func clearBokehResult() {
        bokehTask?.cancel()
        bokehTask = nil
        bokehToken = UUID()
        isBokehRunning = false
        bokehImage = nil
        bokehPNG = nil
        bokehStatus = ""
        bokehError = nil
        if viewMode == .bokeh { viewMode = .primary }
    }

    func clearDepthMap() {
        depthMapData = nil
        depthMapName = ""
        clearBokehResult()
    }

    func setDepthFocus(_ value: Double) { updateDepthFocus(value) }
    func setDepthBand(_ value: Double) { updateDepthBand(value) }
    func setDepthRadius(_ value: Double) { updateDepthRadius(value) }
    func setDepthNearWhite(_ value: Bool) { updateDepthNearWhite(value) }

    private func resetDepthForCapture() {
        clearBokehResult()
        depthMapData = nil
        depthMapName = ""
    }

    func updateDepthFocus(_ value: Double) {
        depthFocus = value
        clearBokehResult()
    }

    func updateDepthBand(_ value: Double) {
        depthBand = value
        clearBokehResult()
    }

    func updateDepthRadius(_ value: Double) {
        depthRadius = value
        clearBokehResult()
    }

    func updateDepthNearWhite(_ value: Bool) {
        depthNearWhite = value
        clearBokehResult()
    }

    func runBokehNow(example: Bool) {
        guard let capture = selectedCapture, !isBokehRunning else { return }
        if !example, depthMapData == nil { return }
        let captureId = capture.id
        let token = UUID()
        bokehToken = token
        isBokehRunning = true
        bokehError = nil
        bokehStatus = "Calculando o desfoque…"
        let settings = BokehSettings(
            focus: depthFocus,
            focusBand: depthBand,
            radius: depthRadius,
            nearIsWhite: example ? false : depthNearWhite
        )
        bokehTask = Task { [weak self] in
            guard let self else { return }
            do {
                let mapData: Data
                if example {
                    mapData = try await self.api.depthExample(captureId: captureId)
                } else if let selectedMap = self.depthMapData {
                    mapData = selectedMap
                } else {
                    throw APIError(status: 0, message: "Selecione um mapa PNG.")
                }
                let png = try await self.api.bokeh(captureId: captureId, mapData: mapData, settings: settings)
                guard token == self.bokehToken, self.selectedCaptureId == captureId else { return }
                guard let image = NSImage(data: png) else {
                    throw APIError(status: 0, message: "O Companion retornou um PNG inválido.")
                }
                self.bokehPNG = png
                self.bokehImage = image
                self.viewMode = .bokeh
                self.bokehStatus = example
                    ? "PNG pronto com estimativa Depth Anything V2 Small. Compare com Primária."
                    : "PNG pronto. Compare com Primária."
            } catch {
                guard token == self.bokehToken else { return }
                if !Task.isCancelled {
                    self.bokehStatus = ""
                    self.bokehError = error.localizedDescription
                }
            }
            if token == self.bokehToken {
                self.isBokehRunning = false
                self.bokehTask = nil
            }
        }
    }

    // MARK: - Export

    func export(_ kind: CaptureExportKind) {
        guard let capture = selectedCapture else { return }
        if kind == .raw && !capture.hasRaw { return }
        let panel = NSSavePanel()
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        switch kind {
        case .original:
            panel.nameFieldStringValue = "\(capture.id).\(capture.extensionForImage)"
            panel.allowedContentTypes = [capture.extensionForImage == "png" ? UTType.png : UTType.jpeg]
        case .raw:
            panel.nameFieldStringValue = "\(capture.id).dng"
            panel.allowedContentTypes = [UTType(filenameExtension: "dng") ?? .data]
        case .xmp:
            panel.nameFieldStringValue = "\(capture.id).xmp"
            panel.allowedContentTypes = [UTType(filenameExtension: "xmp") ?? .xml]
        case .developedPNG:
            panel.nameFieldStringValue = "obtura-\(capture.id)-revelado.png"
            panel.allowedContentTypes = [.png]
        case .bokehPNG:
            panel.nameFieldStringValue = "obtura-\(capture.id)-desfoque.png"
            panel.allowedContentTypes = [.png]
        }
        guard panel.runModal() == .OK, let destination = panel.url else { return }
        let captureId = capture.id
        let captureTitle = capture.title
        Task { [weak self] in
            guard let self else { return }
            do {
                let data: Data
                switch kind {
                case .original:
                    data = try await self.api.imageData(captureId: captureId, variant: "image")
                case .raw:
                    data = try await self.api.imageData(captureId: captureId, variant: "raw")
                case .xmp:
                    data = try await self.api.imageData(captureId: captureId, variant: "xmp")
                case .developedPNG:
                    guard let png = self.developedPNG else {
                        throw APIError(status: 0, message: "Revele a captura antes de salvar.")
                    }
                    data = png
                case .bokehPNG:
                    guard let png = self.bokehPNG else {
                        throw APIError(status: 0, message: "Aplique o desfoque antes de salvar.")
                    }
                    data = png
                }
                try data.write(to: destination, options: .atomic)
                self.showToast("Arquivo salvo: \(destination.lastPathComponent)", icon: "checkmark.circle.fill")
            } catch {
                self.showToast("Falha ao salvar \(captureTitle): \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
            }
        }
    }

    // MARK: - Pairing

    func openPairing() {
        showPairingSheet = true
        pairError = nil
        Task { [weak self] in
            guard let self else { return }
            await self.refreshPairing()
            if self.pairSecret == nil { await self.generatePairSecret() }
            self.startPairPolling()
        }
    }

    func closePairing() {
        showPairingSheet = false
        stopPairPolling()
    }

    func stopPairPolling() {
        pairPollTask?.cancel()
        pairPollTask = nil
    }

    private func startPairPolling() {
        stopPairPolling()
        pairPollTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 2_500_000_000)
                if Task.isCancelled { return }
                await self?.refreshPairing()
            }
        }
    }

    func refreshPairing() async {
        do {
            async let pendingRequest = api.pendingPairings()
            async let devicesRequest = api.pairedDevices()
            let (pending, devices) = try await (pendingRequest, devicesRequest)
            pairPending = pending.pending
            pairedDevices = devices.devices
            pairError = nil
        } catch {
            pairError = "Erro ao consultar pareamento: \(error.localizedDescription)"
        }
    }

    func generatePairSecret() async {
        guard !isPairBusy else { return }
        isPairBusy = true
        defer { isPairBusy = false }
        do {
            pairSecret = try await api.generatePairSecret()
            pairError = nil
            showToast("Novo segredo de Pareamento v2 gerado", icon: "qrcode")
        } catch {
            pairError = "Erro no pareamento: \(error.localizedDescription)"
        }
    }

    func approveClaim(_ claimId: String) async {
        guard !claimId.isEmpty else { return }
        do {
            try await api.approveClaim(claimId)
            showToast("Dispositivo aprovado!", icon: "checkmark.seal.fill")
            await refreshPairing()
        } catch {
            pairError = error.localizedDescription
            showToast("Erro ao aprovar: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
    }

    func denyClaim(_ claimId: String) async {
        guard !claimId.isEmpty else { return }
        do {
            try await api.denyClaim(claimId)
            showToast("Solicitação negada", icon: "xmark.circle.fill")
            await refreshPairing()
        } catch {
            pairError = error.localizedDescription
            showToast("Erro ao negar: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
    }

    func revokeDevice(_ id: String) async {
        do {
            try await api.revokeDevice(id)
            showToast("Token do dispositivo revogado", icon: "trash.fill")
            await refreshPairing()
        } catch {
            pairError = error.localizedDescription
            showToast("Erro ao revogar: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
    }

    // MARK: - Bridge

    func openBridge() {
        showBridgeSheet = true
        bridgeError = nil
        Task { [weak self] in await self?.loadBridgeStatus(populateForm: true) }
    }

    func saveBridgeConfig() async {
        guard !isBridgeBusy else { return }
        isBridgeBusy = true
        bridgeError = nil
        defer { isBridgeBusy = false }
        let update = BridgeConfigUpdate(
            mode: bridgeMode,
            rcloneRemote: bridgeRcloneRemote.trimmingCharacters(in: .whitespacesAndNewlines),
            albumName: bridgeAlbumName.trimmingCharacters(in: .whitespacesAndNewlines)
        )
        do {
            _ = try await api.updateBridgeConfig(update)
            await loadBridgeStatus(populateForm: true)
            showToast("Configuração da ponte atualizada", icon: "checkmark.circle.fill")
        } catch {
            bridgeError = error.localizedDescription
            showToast("Erro ao salvar ponte: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
    }

    func runBridge(dryRun: Bool) async {
        guard !isBridgeBusy else { return }
        isBridgeBusy = true
        bridgeError = nil
        defer { isBridgeBusy = false }
        do {
            let response = try await api.runBridge(dryRun: dryRun)
            bridgeStatus = response.status
            await loadCaptures()
            showToast(response.run.message, icon: "arrow.triangle.2.circlepath")
        } catch {
            bridgeError = error.localizedDescription
            showToast("Erro ao executar ponte: \(error.localizedDescription)", icon: "exclamationmark.triangle.fill")
        }
    }

    // MARK: - Toast & clipboard

    func showToast(_ text: String, icon: String = "checkmark.circle.fill") {
        toastTask?.cancel()
        let message = ToastMessage(text: text, icon: icon)
        toast = message
        toastTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 3_400_000_000)
            guard !Task.isCancelled else { return }
            if self?.toast?.id == message.id { self?.toast = nil }
        }
    }

    func copyToPasteboard(_ text: String, toast message: String? = nil) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
        if let message {
            showToast(message, icon: "doc.on.doc.fill")
        }
    }

    // MARK: - View aliases

    var rustBadge: (text: String, tint: Color) {
        if isDeveloping { return ("Motor RAW Rust · Processando…", Theme.amber) }
        if let stats = developedStats {
            return ("Motor RAW Rust · \(Format.fixed(stats.processingMs, decimals: 1)) ms", Theme.emerald)
        }
        if developError != nil { return ("Motor RAW Rust · Erro", Theme.crimson) }
        return ("Motor RAW Rust · Pronto", Theme.amber)
    }

    var analysisErrors: [String: String] { analysisErrorByCapture }
    var bridgeBusy: Bool { isBridgeBusy }
    func setRecipeFilter(_ value: String) { setFilterRecipe(value) }
    func stopPairingPolling() { stopPairPolling() }
}
