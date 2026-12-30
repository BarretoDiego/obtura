import Foundation

struct ObturaAPI {
    let baseURL: URL
    private let session: URLSession
    private let healthSession: URLSession

    init(baseURL: URL = URL(string: "http://127.0.0.1:4600")!) {
        self.baseURL = baseURL
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 120
        config.timeoutIntervalForResource = 180
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        self.session = URLSession(configuration: config)

        let healthConfig = URLSessionConfiguration.ephemeral
        healthConfig.timeoutIntervalForRequest = 1.2
        healthConfig.timeoutIntervalForResource = 2
        self.healthSession = URLSession(configuration: healthConfig)
    }

    func url(_ path: String, query: [URLQueryItem] = []) -> URL {
        var base = baseURL.absoluteString
        while base.hasSuffix("/") { base.removeLast() }
        let suffix = path.hasPrefix("/") ? path : "/" + path
        var comps = URLComponents(string: base + suffix)!
        if !query.isEmpty { comps.queryItems = query }
        return comps.url ?? URL(string: base + suffix)!
    }

    static func encodePathSegment(_ value: String) -> String {
        value.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? value
    }

    func isHealthy() async -> Bool {
        var req = URLRequest(url: url("/healthz"))
        req.httpMethod = "GET"
        req.timeoutInterval = 1.2
        do {
            let (_, response) = try await healthSession.data(for: req)
            return (response as? HTTPURLResponse)?.statusCode == 200
        } catch {
            return false
        }
    }

    static func errorMessage(from data: Data) -> String? {
        if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            if let message = obj["message"] as? String, !message.isEmpty { return message }
            if let error = obj["error"] as? String, !error.isEmpty { return error }
        }
        if let text = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty {
            if text.count > 240 { return String(text.prefix(240)) + "…" }
            return text
        }
        return nil
    }

    private func perform(
        _ method: String,
        _ path: String,
        query: [URLQueryItem] = [],
        body: Data? = nil,
        contentType: String? = "application/json",
        accept: String = "application/json",
        timeout: TimeInterval? = nil
    ) async throws -> Data {
        var req = URLRequest(url: url(path, query: query))
        req.httpMethod = method
        if let timeout { req.timeoutInterval = timeout }
        if let body { req.httpBody = body }
        if let contentType { req.setValue(contentType, forHTTPHeaderField: "Content-Type") }
        req.setValue(accept, forHTTPHeaderField: "Accept")
        do {
            let (data, response) = try await session.data(for: req)
            guard let http = response as? HTTPURLResponse else {
                throw APIError(status: 0, message: "Resposta inválida do Companion.")
            }
            guard (200..<300).contains(http.statusCode) else {
                let message = Self.errorMessage(from: data) ?? "HTTP \(http.statusCode)"
                throw APIError(status: http.statusCode, message: message)
            }
            return data
        } catch let error as APIError {
            throw error
        } catch {
            throw APIError(status: 0, message: "Não foi possível falar com o Companion: \(error.localizedDescription)")
        }
    }

    private func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw APIError(status: 0, message: "Resposta inesperada do Companion: \(error.localizedDescription)")
        }
    }

    private func get<T: Decodable>(_ path: String, query: [URLQueryItem] = []) async throws -> T {
        let data = try await perform("GET", path, query: query)
        return try decode(T.self, from: data)
    }

    private func postJSON<T: Decodable, B: Encodable>(_ path: String, body: B) async throws -> T {
        let data = try JSONEncoder().encode(body)
        let response = try await perform("POST", path, body: data)
        return try decode(T.self, from: response)
    }

    private func postEmpty<T: Decodable>(_ path: String) async throws -> T {
        let response = try await perform("POST", path, body: Data("{}".utf8))
        return try decode(T.self, from: response)
    }

    // MARK: Endpoints

    func manifest() async throws -> SuiteManifest {
        try await get("/.well-known/suite-service.json")
    }

    func captures(filters: CaptureFilters) async throws -> CapturesResponse {
        try await get("/v1/captures", query: filters.queryItems)
    }

    func recipes() async throws -> RecipesResponse {
        try await get("/v1/recipes")
    }

    func analyze(captureId: String) async throws -> AnalysisReport {
        try await postEmpty("/v1/captures/\(Self.encodePathSegment(captureId))/analyze")
    }

    func develop(_ request: RawDevelopRequest) async throws -> RawDevelopResponse {
        try await postJSON("/v1/raw/develop", body: request)
    }

    func saveRecipe(_ request: SaveRecipeRequest) async throws -> SaveRecipeResponse {
        try await postJSON("/v1/recipes", body: request)
    }

    func imageData(captureId: String, variant: String = "image") async throws -> Data {
        try await perform(
            "GET",
            "/v1/captures/\(Self.encodePathSegment(captureId))/\(variant)",
            contentType: nil,
            accept: "*/*"
        )
    }

    func depthExample(captureId: String) async throws -> Data {
        try await perform(
            "GET",
            "/v1/captures/\(Self.encodePathSegment(captureId))/depth-example",
            contentType: nil,
            accept: "image/png"
        )
    }

    func bokeh(captureId: String, mapData: Data, settings: BokehSettings) async throws -> Data {
        try await perform(
            "POST",
            "/v1/captures/\(Self.encodePathSegment(captureId))/bokeh",
            query: settings.queryItems,
            body: mapData,
            contentType: "image/png",
            accept: "image/png",
            timeout: 180
        )
    }

    func bridgeStatus() async throws -> BridgeStatus {
        try await get("/v1/integrations/status")
    }

    func updateBridgeConfig(_ update: BridgeConfigUpdate) async throws -> BridgeStatus {
        try await postJSON("/v1/integrations/google-photos/config", body: update)
    }

    func runBridge(dryRun: Bool) async throws -> BridgeRunResponse {
        try await postJSON("/v1/integrations/google-photos/run", body: BridgeRunRequest(dryRun: dryRun))
    }

    func generatePairSecret() async throws -> PairSecretResponse {
        try await postEmpty("/v1/admin/pair/secret")
    }

    func pendingPairings() async throws -> PairPendingResponse {
        try await get("/v1/admin/pair/pending")
    }

    func pairedDevices() async throws -> PairedDevicesResponse {
        try await get("/v1/admin/devices")
    }

    func approveClaim(_ id: String) async throws {
        let body = try JSONSerialization.data(withJSONObject: ["role": "owner"])
        _ = try await perform(
            "POST",
            "/v1/admin/pair/approve/\(Self.encodePathSegment(id))",
            body: body
        )
    }

    func denyClaim(_ id: String) async throws {
        _ = try await perform(
            "POST",
            "/v1/admin/pair/deny/\(Self.encodePathSegment(id))",
            body: Data("{}".utf8)
        )
    }

    func revokeDevice(_ id: String) async throws {
        _ = try await perform(
            "DELETE",
            "/v1/admin/devices/\(Self.encodePathSegment(id))"
        )
    }
}

// MARK: - Server-Sent Events

@MainActor
final class SSEClient {
    private var task: Task<Void, Never>?
    private let baseURL: URL

    init(baseURL: URL = URL(string: "http://127.0.0.1:4600")!) {
        self.baseURL = baseURL
    }

    func connect(
        onEvent: @escaping @MainActor (String, String) -> Void,
        onState: @escaping @MainActor (Bool) -> Void
    ) {
        task?.cancel()
        var base = baseURL.absoluteString
        while base.hasSuffix("/") { base.removeLast() }
        let eventsURL = URL(string: base + "/v1/sync/events")!
        task = Task {
            while !Task.isCancelled {
                do {
                    var req = URLRequest(url: eventsURL)
                    req.timeoutInterval = 600
                    req.setValue("text/event-stream", forHTTPHeaderField: "Accept")
                    req.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
                    let (bytes, response) = try await URLSession.shared.bytes(for: req)
                    guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
                        throw URLError(.badServerResponse)
                    }
                    onState(true)
                    var event = "message"
                    for try await line in bytes.lines {
                        if Task.isCancelled { break }
                        if line.hasPrefix("event:") {
                            event = String(line.dropFirst(6)).trimmingCharacters(in: .whitespaces)
                        } else if line.hasPrefix("data:") {
                            let payload = String(line.dropFirst(5)).trimmingCharacters(in: .whitespaces)
                            onEvent(event, payload)
                            event = "message"
                        }
                    }
                    if Task.isCancelled { return }
                    onState(false)
                } catch {
                    if Task.isCancelled { return }
                    onState(false)
                }
                if Task.isCancelled { return }
                try? await Task.sleep(nanoseconds: 2_000_000_000)
            }
        }
    }

    func disconnect() {
        task?.cancel()
        task = nil
    }
}
