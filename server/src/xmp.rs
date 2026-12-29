//! Adobe XMP Sidecar (`.xmp`) generator compatible with Lightroom, Darktable, Capture One,
//! and Adobe Bridge — exporting EXIF, GPS, IPTC location/keywords, Camera Raw (`crs:`),
//! and `obtura:` custom RAW recipe & telemetry tags.

use crate::raw_engine::FilmRecipe;
use crate::store::CaptureRecord;

fn xml_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

fn format_xmp_gps(decimal: f64, pos_hemi: char, neg_hemi: char) -> String {
    let hemi = if decimal >= 0.0 { pos_hemi } else { neg_hemi };
    let abs = decimal.abs();
    let deg = abs.floor() as u32;
    let mins = (abs - (deg as f64)) * 60.0;
    format!("{deg},{mins:.4}{hemi}")
}

fn format_rational_shutter(sec: f64) -> String {
    if sec <= 0.0 {
        return "1/250".to_string();
    }
    if sec >= 1.0 {
        format!("{}/10", (sec * 10.0).round() as u64)
    } else {
        let denom = (1.0 / sec).round().max(1.0) as u64;
        format!("1/{denom}")
    }
}

fn format_rational_decimal(val: f64, scale: i64) -> String {
    let num = (val * scale as f64).round() as i64;
    format!("{num}/{scale}")
}

/// Generates a full standards-compliant Adobe XMP XML sidecar for a capture.
pub fn generate_xmp_sidecar(capture: &CaptureRecord, recipe: Option<&FilmRecipe>) -> String {
    let meta = capture.metadata.as_ref();

    let make = meta
        .map(|m| m.camera_make.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("Samsung");
    let model = meta
        .map(|m| m.camera_model.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(&capture.device_name);
    let lens_model = meta
        .map(|m| m.lens_model.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(&capture.lens_id);
    let physical_focal = meta.map(|m| m.physical_focal_mm as f64).unwrap_or(5.4);
    let color_space = meta.map(|m| m.color_space.as_str()).unwrap_or("Display P3");

    let recipe_id = capture
        .recipe_id
        .as_deref()
        .or(capture.lut_id.as_deref())
        .unwrap_or("sensor_dng_neutral");
    let recipe_name = recipe.map(|r| r.name.as_str()).unwrap_or(recipe_id);

    let mut attrs = Vec::new();
    attrs.push(format!(r#"xmp:CreatorTool="Obtura Companion Rust""#));
    attrs.push(format!(
        r#"xmp:CreateDate="{}""#,
        xml_escape(&capture.captured_at)
    ));
    attrs.push(format!(r#"tiff:Make="{}""#, xml_escape(make)));
    attrs.push(format!(r#"tiff:Model="{}""#, xml_escape(model)));
    attrs.push(format!(r#"tiff:ImageWidth="{}""#, capture.width));
    attrs.push(format!(r#"tiff:ImageLength="{}""#, capture.height));
    attrs.push(format!(
        r#"exif:DateTimeOriginal="{}""#,
        xml_escape(&capture.captured_at)
    ));
    attrs.push(format!(
        r#"exif:ExposureTime="{}""#,
        format_rational_shutter(capture.shutter_speed_sec)
    ));
    attrs.push(format!(
        r#"exif:FNumber="{}""#,
        format_rational_decimal(capture.aperture, 10)
    ));
    attrs.push(format!(
        r#"exif:ExposureBiasValue="{}""#,
        format_rational_decimal(capture.ev_compensation, 10)
    ));
    attrs.push(format!(
        r#"exif:FocalLength="{}""#,
        format_rational_decimal(physical_focal, 10)
    ));
    attrs.push(format!(
        r#"exif:FocalLengthIn35mmFilm="{}""#,
        capture.equiv35mm
    ));
    attrs.push(format!(r#"exifEX:LensModel="{}""#, xml_escape(lens_model)));
    attrs.push(format!(
        r#"photoshop:ICCProfile="{}""#,
        xml_escape(color_space)
    ));

    if let Some(m) = meta {
        if let (Some(latitude), Some(longitude)) = (m.latitude, m.longitude) {
            attrs.push(format!(
                r#"exif:GPSLatitude="{}""#,
                format_xmp_gps(latitude, 'N', 'S')
            ));
            attrs.push(format!(
                r#"exif:GPSLongitude="{}""#,
                format_xmp_gps(longitude, 'E', 'W')
            ));
            if let Some(altitude) = m.altitude_meters {
                attrs.push(format!(
                    r#"exif:GPSAltitude="{}""#,
                    format_rational_decimal(altitude.abs() as f64, 10)
                ));
                attrs.push(format!(
                    r#"exif:GPSAltitudeRef="{}""#,
                    if altitude < 0.0 { "1" } else { "0" }
                ));
            }
        }
        attrs.push(format!(
            r#"exif:GPSImgDirection="{}""#,
            format_rational_decimal(m.compass_heading_deg as f64, 10)
        ));
        attrs.push(r#"exif:GPSImgDirectionRef="T""#.to_string());

        if !m.city.is_empty() {
            attrs.push(format!(r#"photoshop:City="{}""#, xml_escape(&m.city)));
        }
        if !m.state.is_empty() {
            attrs.push(format!(r#"photoshop:State="{}""#, xml_escape(&m.state)));
        }
        if !m.country.is_empty() {
            attrs.push(format!(r#"photoshop:Country="{}""#, xml_escape(&m.country)));
        }
        let loc = if !m.spot_name.is_empty() {
            format!("{} ({})", m.spot_name, m.neighborhood)
        } else {
            m.neighborhood.clone()
        };
        if !loc.is_empty() {
            attrs.push(format!(r#"Iptc4xmpCore:Location="{}""#, xml_escape(&loc)));
        }

        // Custom Obtura telemetry & environment attributes
        attrs.push(format!(
            r#"obtura:SensorSize="{}""#,
            xml_escape(&m.sensor_size)
        ));
        attrs.push(format!(r#"obtura:BitDepth="{}""#, xml_escape(&m.bit_depth)));
        attrs.push(format!(r#"obtura:EV100="{:.2}""#, m.ev100));
        attrs.push(format!(
            r#"obtura:MeteringMode="{}""#,
            xml_escape(&m.metering_mode)
        ));
        attrs.push(format!(
            r#"obtura:FocusMode="{}""#,
            xml_escape(&m.focus_mode)
        ));
        attrs.push(format!(
            r#"obtura:DofRange="{:.1}m - {}""#,
            m.dof_near_meters,
            xml_escape(&m.dof_far_meters)
        ));
        attrs.push(format!(
            r#"obtura:HyperfocalMeters="{:.2}""#,
            m.hyperfocal_meters
        ));
        attrs.push(format!(
            r#"obtura:CompassCardinal="{}""#,
            xml_escape(&m.compass_cardinal)
        ));
        attrs.push(format!(
            r#"obtura:PitchRollDeg="{:.1},{:.1}""#,
            m.pitch_deg, m.roll_deg
        ));
        attrs.push(format!(
            r#"obtura:TransportContext="{}""#,
            xml_escape(&m.transport_context)
        ));
        attrs.push(format!(
            r#"obtura:SolarPhase="{}""#,
            xml_escape(&m.solar_phase)
        ));
        attrs.push(format!(
            r#"obtura:SolarElevationDeg="{:.1}""#,
            m.solar_elevation_deg
        ));
        attrs.push(format!(
            r#"obtura:WeatherAtmosphere="{}""#,
            xml_escape(&m.weather_atmosphere)
        ));
        attrs.push(format!(
            r#"obtura:ColorHarmony="{}""#,
            xml_escape(&m.color_harmony)
        ));
        attrs.push(format!(
            r#"obtura:DynamicRangeStops="{:.1}""#,
            m.dynamic_range_stops
        ));
        attrs.push(format!(
            r#"obtura:FocusSharpnessScore="{}""#,
            m.focus_sharpness_score
        ));
    }

    // Obtura RAW recipe + Camera Raw compatibility settings
    attrs.push(format!(r#"obtura:CaptureId="{}""#, xml_escape(&capture.id)));
    attrs.push(format!(
        r#"obtura:Sha256="{}""#,
        xml_escape(&capture.sha256)
    ));
    attrs.push(format!(
        r#"obtura:WhiteBalanceKelvin="{}""#,
        capture.white_balance_kelvin
    ));
    attrs.push(format!(r#"obtura:RecipeId="{}""#, xml_escape(recipe_id)));
    attrs.push(format!(
        r#"obtura:RecipeName="{}""#,
        xml_escape(recipe_name)
    ));
    attrs.push(format!(r#"obtura:DualCamera="{}""#, capture.has_secondary));
    attrs.push(format!(
        r#"obtura:CritiqueScore="{}""#,
        capture.critique_score
    ));
    if let Some(ref mt) = capture.mission_title {
        attrs.push(format!(r#"obtura:MissionTitle="{}""#, xml_escape(mt)));
    }

    if let Some(r) = recipe {
        let a = &r.adjustments;
        attrs.push(format!(
            r#"crs:Temperature="{}""#,
            capture.white_balance_kelvin
        ));
        attrs.push(format!(r#"crs:Exposure2012="{:+.2}""#, a.exposure_ev));
        attrs.push(format!(
            r#"crs:Contrast2012="{}""#,
            (a.contrast * 100.0).round() as i32
        ));
        attrs.push(format!(
            r#"crs:Highlights2012="{}""#,
            (a.highlights * 100.0).round() as i32
        ));
        attrs.push(format!(
            r#"crs:Shadows2012="{}""#,
            (a.shadows * 100.0).round() as i32
        ));
        attrs.push(format!(
            r#"crs:Saturation="{}""#,
            (a.saturation * 100.0).round() as i32
        ));
        attrs.push(format!(
            r#"crs:Vibrance="{}""#,
            (a.vibrance * 100.0).round() as i32
        ));
        attrs.push(format!(
            r#"crs:Clarity2012="{}""#,
            (a.clarity * 100.0).round() as i32
        ));
        attrs.push(format!(
            r#"crs:GrainAmount="{}""#,
            (a.grain_amount * 100.0).round() as i32
        ));
        attrs.push(format!(r#"crs:ConvertToGrayscale="{}""#, a.monochrome));
        attrs.push(format!(r#"obtura:Halation="{:.2}""#, a.halation));
        attrs.push(format!(r#"obtura:Bloom="{:.2}""#, a.bloom));
        attrs.push(format!(r#"obtura:ColorChrome="{:.2}""#, a.color_chrome));
        attrs.push(format!(r#"obtura:BwFilter="{}""#, xml_escape(&a.bw_filter)));
        attrs.push(format!(r#"obtura:FilmicCurve="{:.2}""#, a.filmic_curve));
        attrs.push(format!(r#"obtura:FadeBlacks="{:.2}""#, a.fade_blacks));
    }

    let keywords_xml = meta
        .map(|m| {
            if m.keywords.is_empty() {
                String::new()
            } else {
                let items: String = m
                    .keywords
                    .iter()
                    .map(|k| format!("          <rdf:li>{}</rdf:li>\n", xml_escape(k)))
                    .collect();
                format!(
                    "      <dc:subject>\n        <rdf:Bag>\n{items}        </rdf:Bag>\n      </dc:subject>\n"
                )
            }
        })
        .unwrap_or_default();

    let description_text = meta
        .map(|m| m.field_notes.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(&capture.critique_summary);
    let title_text = capture
        .mission_title
        .as_deref()
        .or(capture.location_tag.as_deref())
        .unwrap_or(&capture.id);

    let attr_block = attrs
        .into_iter()
        .map(|a| format!("      {a}"))
        .collect::<Vec<_>>()
        .join("\n");

    format!(
        r#"<?xpacket begin="&#xFEFF;" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Obtura Rust RAW Companion 0.1.0">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
      xmlns:xmp="http://ns.adobe.com/xap/1.0/"
      xmlns:tiff="http://ns.adobe.com/tiff/1.0/"
      xmlns:exif="http://ns.adobe.com/exif/1.0/"
      xmlns:exifEX="http://cipa.jp/exif/1.0/"
      xmlns:dc="http://purl.org/dc/elements/1.1/"
      xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
      xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/"
      xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
      xmlns:obtura="https://selfstream.org/ns/obtura/1.0/"
{attr_block}>
      <exif:ISOSpeedRatings>
        <rdf:Seq>
          <rdf:li>{iso}</rdf:li>
        </rdf:Seq>
      </exif:ISOSpeedRatings>
      <dc:title>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">{title}</rdf:li>
        </rdf:Alt>
      </dc:title>
      <dc:description>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">{desc}</rdf:li>
        </rdf:Alt>
      </dc:description>
{keywords}    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>
"#,
        iso = capture.iso,
        title = xml_escape(title_text),
        desc = xml_escape(description_text),
        keywords = keywords_xml
    )
}
