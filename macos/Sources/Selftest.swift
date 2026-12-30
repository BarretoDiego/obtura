import AppKit
import Foundation

enum Selftest {
    static func run() -> Int32 {
        var passed = 0
        var failed = 0
        func check(_ condition: Bool, _ name: String) {
            if condition {
                passed += 1
                print("ok - \(name)")
            } else {
                failed += 1
                print("not ok - \(name)")
            }
        }

        // Formatting
        check(Format.shutterSpeed(0.001219) == "1/820s", "shutter speed fraction")
        check(Format.shutterSpeed(2.5) == "2.5s", "shutter speed seconds")
        check(Format.shutterSpeed(0) == "—", "shutter speed zero")
        check(Format.bytes(4_377_489) == "4.17 MB", "bytes MB")
        check(Format.bytes(2048) == "2.0 KB", "bytes KB")
        check(Format.bytes(0) == "0 B", "bytes zero")
        check(Format.signed(0.3, decimals: 1) == "+0.3", "signed positive")
        check(Format.signed(-1.2, decimals: 1) == "-1.2", "signed negative")
        check(Format.fixed(2.25, decimals: 2) == "2.25", "fixed decimals")
        check(Format.shortCode(from: "Olhar Urbano") == "OU", "short code initials")
        check(Format.shortCode(from: "Branco e Preto") == "BEP", "short code three words")
        check(Format.shortCode(from: "   ") == "CUST", "short code fallback")
        check(Format.parseISO("2026-12-28T16:38:52.993574Z") != nil, "parse ISO fractional")
        check(Format.parseISO("2026-12-28T16:38:54+00:00") != nil, "parse ISO plain")

        // Filters
        check(CaptureFilters().queryItems.isEmpty, "empty filters produce no query items")
        var filters = CaptureFilters()
        filters.lens = "dual"
        filters.format = "raw"
        filters.style = "night"
        filters.recipe = "ricoh_positive_film"
        filters.query = "  paulista "
        let query = Dictionary(uniqueKeysWithValues: filters.queryItems.map { ($0.name, $0.value ?? "") })
        check(query["dual"] == "1" && query["lens"] == nil, "dual lens filter")
        check(query["format"] == "raw", "format filter")
        check(query["style"] == "night", "style filter")
        check(query["recipe"] == "ricoh_positive_film", "recipe filter")
        check(query["q"] == "paulista", "trimmed search query")
        check(filters.hasActiveFilters, "active filters flag")

        var lensOnly = CaptureFilters()
        lensOnly.lens = "24mm"
        let lensQuery = Dictionary(uniqueKeysWithValues: lensOnly.queryItems.map { ($0.name, $0.value ?? "") })
        check(lensQuery["lens"] == "24mm" && lensQuery["dual"] == nil, "single lens filter")

        // RAW adjustments
        let partialAdjustments = Data(#"{"exposureEv":0.5,"monochrome":true,"bwFilter":"red"}"#.utf8)
        if let decoded = try? JSONDecoder().decode(RawAdjustments.self, from: partialAdjustments) {
            check(decoded.exposureEv == 0.5, "adjustments decode exposure")
            check(decoded.monochrome && decoded.bwFilter == "red", "adjustments decode monochrome")
            check(decoded.grainRoughness == 0.5 && decoded.clarity == 0, "adjustments defaults")
            let encoded = try? JSONEncoder().encode(decoded)
            let object = encoded.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
            check(object?["exposureEv"] as? Double == 0.5, "adjustments encode exposure")
            check(object?["chromaticAberration"] != nil, "adjustments encode full key set")
            check(object?["bwFilter"] as? String == "red", "adjustments encode bwFilter")
        } else {
            check(false, "adjustments decode")
        }

        let suggested = SuggestedAdjustments(
            exposureEv: 1.0,
            highlights: 25,
            shadows: -50,
            contrast: 60,
            tempShift: -15,
            tintShift: 0,
            saturation: 10,
            clarity: 10,
            grainAmount: 30,
            halation: 0,
            vignette: -20
        )
        var adjusted = RawAdjustments()
        adjusted.applySuggested(suggested)
        check(adjusted.exposureEv == 1.0, "suggested exposure")
        check(adjusted.highlights == 0.25, "suggested highlights percent")
        check(adjusted.shadows == -0.5, "suggested shadows percent")
        check(adjusted.contrast == 0.6, "suggested contrast percent")
        check(adjusted.tempShift == -0.15, "suggested temp percent")
        check(adjusted.clarity == 0.1, "suggested clarity percent")
        check(adjusted.grainAmount == 0.3, "suggested grain percent")
        check(adjusted.vignette == -0.2, "suggested vignette percent")
        check(suggested.summary.contains("Temp -15"), "suggested summary")

        // Capture decoding
        let captureJSON = #"""
        {
          "captures": [
            {
              "id": "cap-1",
              "capturedAt": "2026-12-28T16:38:52.993574Z",
              "syncedAt": "2026-12-28T16:38:54.342578+00:00",
              "sha256": "97eb0776919c08b67a2fdf8ece7a20014ef1add2153bcd72b93e3b4e4242a170",
              "deviceName": "SM-S926B",
              "lensId": "wide_24mm",
              "equiv35mm": 24,
              "aperture": 1.8,
              "iso": 50,
              "shutterSpeedSec": 0.002,
              "whiteBalanceKelvin": 5500,
              "focusDistanceMeters": 3.0,
              "evCompensation": -0.3,
              "format": "jpeg",
              "hasRaw": true,
              "hasSecondary": false,
              "recipeId": "kodak_portra_400",
              "missionTitle": "Paulista ao entardecer",
              "locationTag": "Av. Paulista",
              "styleCategory": "street",
              "width": 4000,
              "height": 3000,
              "fileSizeBytes": 4377489,
              "histogram": [1, 2, 3, 4],
              "dominantColors": ["#111215", "#F5A623"],
              "critiqueScore": 88,
              "critiqueSummary": "Ótima fotografia!",
              "googlePhotosStatus": "pending",
              "imageContentType": "image/jpeg",
              "imagePath": "captures/x.jpg",
              "metadata": {
                "cameraMake": "samsung",
                "cameraModel": "SM-S926B",
                "lensModel": "Wide 24mm f/1.8",
                "sensorSize": "1/1.56\"",
                "megapixels": 12.0,
                "bitDepth": "8-bit JPEG",
                "colorSpace": "sRGB",
                "oisActive": true,
                "hardwareLevel": "FULL",
                "physicalFocalMm": 6.7,
                "ev100": 13.96,
                "meteringMode": "center",
                "focusMode": "AF",
                "dofNearMeters": 1.2,
                "dofFarMeters": "∞",
                "hyperfocalMeters": 3.4,
                "bracketingMode": "",
                "latitude": -23.56141,
                "longitude": -46.65588,
                "altitudeMeters": 760.0,
                "compassHeadingDeg": 120.0,
                "compassCardinal": "SE",
                "pitchDeg": 1.5,
                "rollDeg": -0.5,
                "neighborhood": "Bela Vista",
                "city": "São Paulo",
                "state": "SP",
                "country": "Brasil",
                "spotId": "sp-paulista",
                "spotName": "MASP",
                "transportContext": "a pé",
                "solarPhase": "dourada",
                "solarElevationDeg": 12.4,
                "weatherAtmosphere": "céu limpo",
                "colorHarmony": "quente",
                "dynamicRangeStops": 10.5,
                "clippedHighlightsPct": 0.2,
                "crushedShadowsPct": 0.0,
                "focusSharpnessScore": 72,
                "keywords": ["paulista", "street"],
                "fieldNotes": "Luz lateral forte"
              }
            }
          ],
          "total": 1,
          "depthExampleCaptureId": null
        }
        """#
        do {
            let response = try JSONDecoder().decode(CapturesResponse.self, from: Data(captureJSON.utf8))
            check(response.captures.count == 1, "capture list decode")
            let capture = response.captures[0]
            check(capture.id == "cap-1", "capture id")
            check(capture.title == "Paulista ao entardecer", "capture title prefers mission")
            check(capture.cardLocation == "Av. Paulista", "capture card location")
            check(capture.recipeReference == "kodak_portra_400", "capture recipe reference")
            check(capture.exifLine == "f/1.8 · 1/500s · ISO 50", "capture exif line")
            check(capture.extensionForImage == "jpg", "capture image extension")
            check(capture.thumbnailDataKey.hasPrefix("cap-1-97eb0776919c"), "capture thumbnail cache key")
            check(capture.hasRaw && !capture.hasSecondary, "capture flags")
            check(capture.metadata?.city == "São Paulo", "capture rich metadata decode")
            check(capture.metadata?.keywords.count == 2, "capture keywords decode")
            check(capture.metadata?.dualSyncDeltaMs == nil, "capture optional metadata")
            check(response.depthExampleCaptureId == nil, "depth example id nullable")
        } catch {
            check(false, "capture decode: \(error)")
        }

        // Recipes
        let recipeJSON = #"""
        {
          "recipes": [
            {
              "id": "kodak_portra_400",
              "name": "Kodak Portra 400",
              "shortCode": "POR",
              "inspiredBy": "Kodak Portra 400",
              "category": "portrait",
              "description": "Pele suave e cores naturais.",
              "bestFor": "Retratos",
              "isBuiltIn": true,
              "slot": null,
              "swatches": ["#F5A623", "#38BDF8"],
              "adjustments": { "exposureEv": 0.1, "saturation": 0.2 }
            }
          ],
          "total": 1
        }
        """#
        do {
            let response = try JSONDecoder().decode(RecipesResponse.self, from: Data(recipeJSON.utf8))
            check(response.recipes.count == 1, "recipes decode")
            let recipe = response.recipes[0]
            check(recipe.id == "kodak_portra_400", "recipe id")
            check(recipe.menuLabel == "POR · Kodak Portra 400", "recipe menu label")
            check(recipe.summary.contains("Pele suave"), "recipe summary")
            check(recipe.adjustments.exposureEv == 0.1 && recipe.adjustments.grainRoughness == 0.5, "recipe adjustments decode")
        } catch {
            check(false, "recipe decode: \(error)")
        }

        let saveRequest = SaveRecipeRequest(
            name: "Paulista Noite",
            shortCode: "PN",
            inspiredBy: "Custom",
            category: "custom",
            description: "Teste",
            bestFor: "Uso pessoal",
            swatches: ["#000000"],
            adjustments: RawAdjustments()
        )
        if let encoded = try? JSONEncoder().encode(saveRequest),
           let object = try? JSONSerialization.jsonObject(with: encoded) as? [String: Any] {
            check(object["shortCode"] as? String == "PN", "save recipe encodes shortCode")
            check(object["adjustments"] is [String: Any], "save recipe encodes adjustments")
        } else {
            check(false, "save recipe encode")
        }

        // Analysis
        let analysisJSON = #"""
        {
          "captureId": "cap-1",
          "score": 91,
          "verdict": "Excelente captura",
          "strengths": ["Boa exposição"],
          "improvements": ["Aumentar claridade"],
          "quickTips": ["Teste outro WB"],
          "suggestedAdjustments": {
            "exposureEv": 0.0,
            "highlights": 0.0,
            "shadows": 0.0,
            "contrast": 0.0,
            "tempShift": -15.0,
            "tintShift": 0.0,
            "saturation": 0.0,
            "clarity": 10.0,
            "grainAmount": 0.0,
            "halation": 0.0,
            "vignette": 0.0
          },
          "imageStats": {
            "width": 1024,
            "height": 768,
            "meanLuma": 130.79,
            "meanR": 146.31,
            "meanG": 127.51,
            "meanB": 117.59,
            "lumaStdDev": 60.78,
            "contrast": 47.67,
            "lumaP05": 37.0,
            "lumaP95": 219.0,
            "highlightClippingPct": 0.0,
            "shadowCrushingPct": 0.0,
            "saturation": 27.76,
            "sharpness": 124.64,
            "sharpnessScore": 56.92,
            "noise": 0.99,
            "colorCast": "warm",
            "colorCastStrength": 10.88,
            "estimatedTempK": 4650,
            "lumaHistogram": [0, 5, 17]
          },
          "elapsedMs": 377.97
        }
        """#
        do {
            let report = try JSONDecoder().decode(AnalysisReport.self, from: Data(analysisJSON.utf8))
            check(report.score == 91, "analysis score")
            check(report.imageStats.castLabel == "Quente", "analysis cast label")
            check(report.suggestedAdjustments.summary.contains("Temp -15"), "analysis suggested summary")
            check(report.imageStats.lumaHistogram.count == 3, "analysis histogram")
        } catch {
            check(false, "analysis decode: \(error)")
        }

        // Bridge
        let bridgeJSON = #"""
        {
          "mode": "dry-run",
          "revelaInboxDir": "",
          "revelaUrl": "",
          "rcloneRemote": "gphotos:album/Obtura",
          "albumName": "Obtura",
          "hasOauthCredentials": false,
          "pendingCount": 3,
          "syncedCount": 1,
          "recentRuns": [
            {
              "timestamp": "2026-12-28T16:38:54.342Z",
              "mode": "dry-run",
              "dryRun": true,
              "processedCount": 3,
              "captureIds": ["cap-1"],
              "copiedFiles": [],
              "skippedFiles": [],
              "message": "Simulação concluída"
            }
          ]
        }
        """#
        do {
            let status = try JSONDecoder().decode(BridgeStatus.self, from: Data(bridgeJSON.utf8))
            check(status.mode == "dry-run" && status.pendingCount == 3, "bridge status decode")
            check(status.recentRuns.count == 1 && status.recentRuns[0].dryRun, "bridge runs decode")
        } catch {
            check(false, "bridge decode: \(error)")
        }

        // Pairing
        let pendingJSON = #"""
        {"pending":[{"requestId":"req-1","device":"Galaxy S24","platform":"android","code":"625877"}]}
        """#
        do {
            let response = try JSONDecoder().decode(PairPendingResponse.self, from: Data(pendingJSON.utf8))
            let claim = response.pending[0]
            check(claim.claimId == "req-1", "pending claim id")
            check(claim.displayName == "Galaxy S24", "pending device name")
            check(claim.rowID == "req-1-625877", "pending row id")
        } catch {
            check(false, "pending decode: \(error)")
        }
        let pendingAlt = #"{"id":"abc","deviceName":"S24","code":"111222"}"#
        if let claim = try? JSONDecoder().decode(PairPending.self, from: Data(pendingAlt.utf8)) {
            check(claim.claimId == "abc" && claim.displayName == "S24", "pending flexible keys")
        } else {
            check(false, "pending flexible decode")
        }
        let secretJSON = #"{"secret":"abc","expiresAt":"2026-12-30T03:13:30.882Z","expiresInSec":600,"uri":"obtura://pair?v=2&pair=abc"}"#
        if let secret = try? JSONDecoder().decode(PairSecretResponse.self, from: Data(secretJSON.utf8)) {
            check(secret.secret == "abc" && secret.uri.contains("pair=abc"), "pair secret decode")
        } else {
            check(false, "pair secret decode")
        }
        let devicesJSON = #"{"devices":[{"createdAt":"2026-12-28T01:37:57.060Z","id":"58b0d9f87b158fd0","lastSeenAt":"2026-12-30T02:53:15.371Z","name":"Galaxy S24 (Obtura)","platform":"android","role":"owner"}]}"#
        if let devices = try? JSONDecoder().decode(PairedDevicesResponse.self, from: Data(devicesJSON.utf8)) {
            check(devices.devices.count == 1 && devices.devices[0].role == "owner", "paired devices decode")
        } else {
            check(false, "paired devices decode")
        }

        // Bokeh settings
        let bokehItems = Dictionary(uniqueKeysWithValues: BokehSettings(focus: 25, focusBand: 6, radius: 20, nearIsWhite: true).queryItems.map { ($0.name, $0.value ?? "") })
        check(bokehItems["focus"] == "0.2500", "bokeh focus query")
        check(bokehItems["focusBand"] == "0.0600", "bokeh band query")
        check(bokehItems["radius"] == "20", "bokeh radius query")
        check(bokehItems["nearIsWhite"] == "true", "bokeh nearIsWhite query")

        // API helper
        let api = ObturaAPI()
        check(api.url("/healthz").absoluteString == "http://127.0.0.1:4600/healthz", "api URL build")
        check(api.url("/v1/captures", query: [URLQueryItem(name: "q", value: "São Paulo")]).absoluteString.contains("q=S%C3%A3o%20Paulo"), "api query encoding")
        check(ObturaAPI.encodePathSegment("a b") == "a%20b", "api path segment encoding")
        check(ObturaAPI.errorMessage(from: Data(#"{"message":"Falha teste"}"#.utf8)) == "Falha teste", "api error message")
        check(ObturaAPI.errorMessage(from: Data()) == nil, "api empty error message")

        // QR code
        check(QRCodeRenderer.image(from: "obtura://pair?v=2&pair=teste") != nil, "QR code renders")

        print("selftest: \(passed) passed, \(failed) failed")
        return failed == 0 ? 0 : 1
    }
}
