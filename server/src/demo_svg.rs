//! Synthetic atmospheric São Paulo street & Brazil trail/coastal photographic SVG frames
//! and valid little-endian TIFF/DNG binary header stubs for `DEMO_MODE=1`.

/// Generates a minimal valid little-endian TIFF/DNG binary header containing:
/// - Magic `II\x2A\x00`
/// - IFD0 at offset 8 with 2 entries:
///   - `ImageDescription` (0x010E, ASCII)
///   - `DNGVersion` (0xC612, BYTE[4] = 1.4.0.0)
pub fn demo_dng_stub(title: &str) -> Vec<u8> {
    let mut desc = format!("Obtura DEMO RAW DNG - {title}").into_bytes();
    desc.push(0);
    let desc_len = desc.len() as u32;
    let desc_offset: u32 = 38;

    let mut buf = Vec::with_capacity(38 + desc.len());
    // TIFF Little-Endian header
    buf.extend_from_slice(&[b'I', b'I', 0x2A, 0x00]);
    buf.extend_from_slice(&8u32.to_le_bytes()); // IFD0 offset
    buf.extend_from_slice(&2u16.to_le_bytes()); // 2 entries

    // Entry 1: ImageDescription (0x010E), ASCII (2)
    buf.extend_from_slice(&0x010Eu16.to_le_bytes());
    buf.extend_from_slice(&2u16.to_le_bytes());
    buf.extend_from_slice(&desc_len.to_le_bytes());
    buf.extend_from_slice(&desc_offset.to_le_bytes());

    // Entry 2: DNGVersion (0xC612), BYTE (1), count=4, inline 1.4.0.0
    buf.extend_from_slice(&0xC612u16.to_le_bytes());
    buf.extend_from_slice(&1u16.to_le_bytes());
    buf.extend_from_slice(&4u32.to_le_bytes());
    buf.extend_from_slice(&[0x01, 0x04, 0x00, 0x00]);

    // Next IFD offset = 0
    buf.extend_from_slice(&0u32.to_le_bytes());
    buf.extend_from_slice(&desc);
    buf
}

pub const DEMO_SVG_PAULISTA_NEON: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#070812"/>
      <stop offset="52%" stop-color="#14112B"/>
      <stop offset="100%" stop-color="#291233"/>
    </linearGradient>
    <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#171422"/>
      <stop offset="45%" stop-color="#11101C"/>
      <stop offset="100%" stop-color="#07080C"/>
    </linearGradient>
    <radialGradient id="magentaGlow" cx="28%" cy="46%" r="36%">
      <stop offset="0%" stop-color="#FF2E88" stop-opacity="0.72"/>
      <stop offset="45%" stop-color="#C81D77" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#FF2E88" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="cyanGlow" cx="74%" cy="42%" r="34%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.65"/>
      <stop offset="45%" stop-color="#0EA5E9" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="amberHead" cx="50%" cy="58%" r="22%">
      <stop offset="0%" stop-color="#F5A623" stop-opacity="0.85"/>
      <stop offset="50%" stop-color="#E5484D" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <filter id="blurSoft"><feGaussianBlur stdDeviation="12"/></filter>
    <filter id="blurHeavy"><feGaussianBlur stdDeviation="28"/></filter>
  </defs>
  <rect width="1600" height="1067" fill="url(#sky)"/>
  <rect width="1600" height="1067" fill="url(#magentaGlow)"/>
  <rect width="1600" height="1067" fill="url(#cyanGlow)"/>
  <g fill="#0A0B14">
    <rect x="0" y="130" width="175" height="510"/>
    <rect x="190" y="70" width="150" height="570"/>
    <rect x="355" y="190" width="130" height="450"/>
    <rect x="1080" y="110" width="170" height="530"/>
    <rect x="1265" y="45" width="165" height="595"/>
    <rect x="1445" y="160" width="155" height="480"/>
  </g>
  <rect x="460" y="330" width="660" height="165" fill="#12141E" stroke="#2D3145" stroke-width="2"/>
  <rect x="495" y="305" width="38" height="335" fill="#C92A37"/>
  <rect x="1050" y="305" width="38" height="335" fill="#C92A37"/>
  <rect x="460" y="300" width="660" height="28" fill="#E5484D"/>
  <g fill="#38BDF8" opacity="0.58">
    <rect x="215" y="120" width="22" height="8"/><rect x="248" y="120" width="22" height="8"/><rect x="282" y="120" width="30" height="8"/>
    <rect x="215" y="155" width="44" height="8"/><rect x="282" y="155" width="22" height="8"/>
    <rect x="1295" y="95" width="40" height="9"/><rect x="1350" y="95" width="52" height="9"/>
    <rect x="1295" y="132" width="26" height="9"/><rect x="1335" y="132" width="66" height="9"/>
    <rect x="1110" y="180" width="55" height="8"/><rect x="1180" y="180" width="35" height="8"/>
  </g>
  <g fill="#FF2E88" opacity="0.72">
    <rect x="40" y="210" width="85" height="12"/><rect x="40" y="242" width="55" height="10"/>
    <rect x="1475" y="235" width="90" height="12"/>
  </g>
  <rect x="0" y="640" width="1600" height="427" fill="url(#road)"/>
  <g filter="url(#blurSoft)" opacity="0.78">
    <rect x="120" y="655" width="240" height="390" fill="#FF2E88" opacity="0.28"/>
    <rect x="485" y="648" width="56" height="350" fill="#E5484D" opacity="0.45"/>
    <rect x="1040" y="648" width="56" height="350" fill="#E5484D" opacity="0.42"/>
    <rect x="1180" y="655" width="280" height="380" fill="#22D3EE" opacity="0.28"/>
    <ellipse cx="800" cy="760" rx="220" ry="95" fill="#F5A623" opacity="0.26"/>
  </g>
  <polygon points="785,640 815,640 940,1067 660,1067" fill="#E5484D" opacity="0.18"/>
  <line x1="785" y1="640" x2="660" y2="1067" stroke="#F5A623" stroke-width="3" opacity="0.42"/>
  <line x1="815" y1="640" x2="940" y2="1067" stroke="#F5A623" stroke-width="3" opacity="0.42"/>
  <g filter="url(#blurHeavy)">
    <circle cx="310" cy="540" r="34" fill="#FF2E88" opacity="0.75"/>
    <circle cx="1235" cy="525" r="38" fill="#38BDF8" opacity="0.78"/>
    <circle cx="715" cy="605" r="24" fill="#F5A623" opacity="0.82"/>
    <circle cx="885" cy="600" r="22" fill="#E5484D" opacity="0.82"/>
  </g>
  <rect width="1600" height="1067" fill="url(#amberHead)"/>
  <g fill="#06070B" stroke="#F5A623" stroke-opacity="0.35" stroke-width="2">
    <circle cx="752" cy="832" r="44" fill="none" stroke="#1B1F26" stroke-width="7"/>
    <circle cx="858" cy="832" r="44" fill="none" stroke="#1B1F26" stroke-width="7"/>
    <path d="M752 832 L795 770 L842 770 L858 832 M795 770 L805 832 L858 832" fill="none" stroke="#121418" stroke-width="6"/>
    <circle cx="815" cy="705" r="18" fill="#06070B"/>
    <path d="M812 724 L786 768 L810 818 L830 768 Z" fill="#06070B"/>
  </g>
  <ellipse cx="742" cy="792" rx="16" ry="7" fill="#E5484D" filter="url(#blurSoft)"/>
  <circle cx="742" cy="792" r="5" fill="#FF9AA2"/>
  <g stroke="#BAE6FD" stroke-opacity="0.22" stroke-width="1.5">
    <line x1="120" y1="40" x2="85" y2="210"/><line x1="340" y1="90" x2="305" y2="270"/>
    <line x1="590" y1="30" x2="555" y2="200"/><line x1="910" y1="60" x2="875" y2="250"/>
    <line x1="1190" y1="110" x2="1155" y2="310"/><line x1="1430" y1="50" x2="1395" y2="230"/>
    <line x1="250" y1="420" x2="215" y2="620"/><line x1="1360" y1="460" x2="1325" y2="680"/>
  </g>
</svg>"##;

pub const DEMO_SVG_PAULISTA_SECONDARY: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="uwSky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#05060D"/>
      <stop offset="55%" stop-color="#1B1233"/>
      <stop offset="100%" stop-color="#0B2239"/>
    </linearGradient>
    <filter id="uwBlur"><feGaussianBlur stdDeviation="16"/></filter>
  </defs>
  <rect width="1600" height="1067" fill="url(#uwSky)"/>
  <polygon points="0,0 380,0 640,680 0,760" fill="#0B0D18"/>
  <polygon points="1600,0 1220,0 960,680 1600,760" fill="#0B0D18"/>
  <rect x="0" y="680" width="1600" height="387" fill="#0C0D16"/>
  <g filter="url(#uwBlur)" opacity="0.65">
    <polygon points="180,680 560,680 280,1067 0,1067" fill="#FF2E88" opacity="0.38"/>
    <polygon points="1040,680 1420,680 1600,1067 1320,1067" fill="#38BDF8" opacity="0.38"/>
  </g>
  <line x1="760" y1="680" x2="540" y2="1067" stroke="#E5484D" stroke-width="5" opacity="0.7"/>
  <line x1="840" y1="680" x2="1060" y2="1067" stroke="#38BDF8" stroke-width="5" opacity="0.7"/>
  <circle cx="800" cy="645" r="95" fill="#F5A623" opacity="0.18" filter="url(#uwBlur)"/>
  <text x="64" y="1005" fill="#38BDF8" font-family="monospace" font-size="24" opacity="0.68">DUAL-CAM SECONDARY · 13mm ULTRAWIDE · AV. PAULISTA</text>
</svg>"##;

pub const DEMO_SVG_MINHOCAO_GOLDEN: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1E1420"/>
      <stop offset="40%" stop-color="#6B2B1E"/>
      <stop offset="72%" stop-color="#D97706"/>
      <stop offset="100%" stop-color="#FDE68A"/>
    </linearGradient>
    <radialGradient id="sun" cx="52%" cy="58%" r="38%">
      <stop offset="0%" stop-color="#FFFBEB" stop-opacity="0.98"/>
      <stop offset="22%" stop-color="#F5A623" stop-opacity="0.86"/>
      <stop offset="60%" stop-color="#EA580C" stop-opacity="0.30"/>
      <stop offset="100%" stop-color="#1C1917" stop-opacity="0"/>
    </radialGradient>
    <filter id="haze"><feGaussianBlur stdDeviation="20"/></filter>
  </defs>
  <rect width="1600" height="1067" fill="url(#gSky)"/>
  <rect width="1600" height="1067" fill="url(#sun)"/>
  <g fill="#161114">
    <rect x="0" y="0" width="320" height="780"/>
    <rect x="320" y="95" width="150" height="685" fill="#231719"/>
    <rect x="470" y="210" width="95" height="570" fill="#341E1C"/>
    <rect x="1260" y="0" width="340" height="780"/>
    <rect x="1115" y="80" width="145" height="700" fill="#231719"/>
    <rect x="1020" y="220" width="95" height="560" fill="#341E1C"/>
  </g>
  <g stroke="#F59E0B" stroke-opacity="0.35" stroke-width="2">
    <line x1="320" y1="180" x2="470" y2="180"/><line x1="320" y1="240" x2="470" y2="240"/>
    <line x1="320" y1="300" x2="470" y2="300"/><line x1="320" y1="360" x2="470" y2="360"/>
    <line x1="1115" y1="160" x2="1260" y2="160"/><line x1="1115" y1="220" x2="1260" y2="220"/>
    <line x1="1115" y1="280" x2="1260" y2="280"/><line x1="1115" y1="340" x2="1260" y2="340"/>
  </g>
  <rect x="0" y="750" width="1600" height="317" fill="#181214"/>
  <polygon points="540,750 1060,750 1320,1067 280,1067" fill="#F5A623" opacity="0.24" filter="url(#haze)"/>
  <g fill="#0D090B">
    <circle cx="670" cy="835" r="46" fill="none" stroke="#0D090B" stroke-width="9"/>
    <circle cx="788" cy="835" r="46" fill="none" stroke="#0D090B" stroke-width="9"/>
    <path d="M670 835 L720 770 L774 770 L788 835 M720 770 L732 835 L788 835" fill="none" stroke="#0D090B" stroke-width="8"/>
    <circle cx="734" cy="692" r="20"/>
    <path d="M726 712 L702 770 L734 812 L756 760 Z"/>
    <circle cx="890" cy="798" r="28" fill="none" stroke="#1E1315" stroke-width="6"/>
    <circle cx="962" cy="798" r="28" fill="none" stroke="#1E1315" stroke-width="6"/>
    <circle cx="928" cy="712" r="13" fill="#1E1315"/>
    <path d="M925 726 L908 765 L936 785 L945 752 Z" fill="#1E1315"/>
  </g>
  <polygon points="650,880 795,880 510,1067 240,1067" fill="#090708" opacity="0.58"/>
  <polygon points="880,828 970,828 1190,1067 990,1067" fill="#090708" opacity="0.45"/>
</svg>"##;

pub const DEMO_SVG_MINHOCAO_SECONDARY: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="m2Sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1E1B2E"/>
      <stop offset="50%" stop-color="#9A3412"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="1067" fill="url(#m2Sky)"/>
  <rect x="0" y="0" width="210" height="760" fill="#140F12"/>
  <rect x="1390" y="0" width="210" height="760" fill="#140F12"/>
  <rect x="0" y="720" width="1600" height="347" fill="#171214"/>
  <line x1="0" y1="720" x2="1600" y2="720" stroke="#F5A623" stroke-width="3" opacity="0.65"/>
  <circle cx="800" cy="540" r="140" fill="#FEF3C7" opacity="0.28"/>
  <text x="64" y="1005" fill="#F5A623" font-family="monospace" font-size="24" opacity="0.72">DUAL-CAM SECONDARY · 24mm WIDE · MINHOCÃO GOLDEN HOUR</text>
</svg>"##;

pub const DEMO_SVG_CENTRO_BW: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="bwSky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#09090B"/>
      <stop offset="48%" stop-color="#27272A"/>
      <stop offset="100%" stop-color="#E4E4E7"/>
    </linearGradient>
    <linearGradient id="beam" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.88"/>
      <stop offset="55%" stop-color="#D4D4D8" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="1067" fill="url(#bwSky)"/>
  <g fill="none" stroke="#F4F4F5" stroke-width="6" opacity="0.75">
    <path d="M0 120 Q 420 40 760 210 T 1600 160"/>
    <path d="M0 185 Q 420 105 760 275 T 1600 225"/>
    <path d="M0 250 Q 420 170 760 340 T 1600 290"/>
    <path d="M0 315 Q 420 235 760 405 T 1600 355"/>
    <path d="M0 380 Q 420 300 760 470 T 1600 420"/>
    <path d="M0 445 Q 420 365 760 535 T 1600 485"/>
  </g>
  <polygon points="0,0 590,0 320,1067 0,1067" fill="#09090B"/>
  <polygon points="1040,0 1600,0 1600,1067 1280,1067" fill="#18181B"/>
  <polygon points="1040,0 1320,0 620,1067 290,1067" fill="url(#beam)"/>
  <polygon points="320,740 1280,740 1440,1067 180,1067" fill="#111113"/>
  <polygon points="780,740 1120,740 740,1067 390,1067" fill="#E4E4E7" opacity="0.82"/>
  <circle cx="845" cy="790" r="14" fill="#09090B"/>
  <path d="M845 805 L830 875 L862 875 Z" fill="#09090B"/>
  <polygon points="832,875 860,875 610,1067 510,1067" fill="#09090B" opacity="0.92"/>
</svg>"##;

pub const DEMO_SVG_LIBERDADE_BLUE: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="blueHour" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#060D24"/>
      <stop offset="52%" stop-color="#102A5C"/>
      <stop offset="100%" stop-color="#1E3A5F"/>
    </linearGradient>
    <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF7ED" stop-opacity="0.95"/>
      <stop offset="35%" stop-color="#F59E0B" stop-opacity="0.65"/>
      <stop offset="70%" stop-color="#E5484D" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#E5484D" stop-opacity="0"/>
    </radialGradient>
    <filter id="halation"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  <rect width="1600" height="1067" fill="url(#blueHour)"/>
  <rect x="0" y="270" width="380" height="530" fill="#0B132B"/>
  <rect x="1220" y="250" width="380" height="550" fill="#0B132B"/>
  <path d="M350 280 Q 800 325 1250 280 L1270 325 Q 800 368 330 325 Z" fill="#DC2626"/>
  <rect x="420" y="385" width="760" height="32" fill="#B91C1C"/>
  <rect x="475" y="320" width="52" height="520" fill="#DC2626"/>
  <rect x="1073" y="320" width="52" height="520" fill="#DC2626"/>
  <rect x="780" y="325" width="40" height="82" fill="#991B1B"/>
  <g>
    <circle cx="330" cy="480" r="88" fill="url(#lanternGlow)"/>
    <circle cx="330" cy="480" r="24" fill="#FFF7ED"/>
    <circle cx="375" cy="515" r="70" fill="url(#lanternGlow)"/>
    <circle cx="375" cy="515" r="19" fill="#FFF7ED"/>
    <circle cx="1270" cy="480" r="88" fill="url(#lanternGlow)"/>
    <circle cx="1270" cy="480" r="24" fill="#FFF7ED"/>
    <circle cx="1225" cy="515" r="70" fill="url(#lanternGlow)"/>
    <circle cx="1225" cy="515" r="19" fill="#FFF7ED"/>
    <circle cx="620" cy="575" r="56" fill="url(#lanternGlow)"/>
    <circle cx="620" cy="575" r="14" fill="#FEF3C7"/>
    <circle cx="980" cy="575" r="56" fill="url(#lanternGlow)"/>
    <circle cx="980" cy="575" r="14" fill="#FEF3C7"/>
  </g>
  <rect x="0" y="790" width="1600" height="277" fill="#091124"/>
  <g filter="url(#halation)" opacity="0.52">
    <ellipse cx="350" cy="910" rx="110" ry="42" fill="#F59E0B"/>
    <ellipse cx="1250" cy="910" rx="110" ry="42" fill="#F59E0B"/>
    <ellipse cx="800" cy="890" rx="220" ry="50" fill="#E5484D" opacity="0.45"/>
  </g>
</svg>"##;

pub const DEMO_SVG_SERRA_TRAIL: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="dawnSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="42%" stop-color="#1E3A5F"/>
      <stop offset="76%" stop-color="#D97706"/>
      <stop offset="100%" stop-color="#FDE68A"/>
    </linearGradient>
    <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#0F172A" stop-opacity="0"/>
    </linearGradient>
    <filter id="mistBlur"><feGaussianBlur stdDeviation="22"/></filter>
  </defs>
  <rect width="1600" height="1067" fill="url(#dawnSky)"/>
  <circle cx="1120" cy="410" r="185" fill="#FDE68A" opacity="0.48" filter="url(#mistBlur)"/>
  <path d="M0 530 Q 260 390 520 465 T 1040 420 T 1600 480 L1600 1067 L0 1067 Z" fill="#2A4365"/>
  <rect x="0" y="470" width="1600" height="140" fill="url(#mist)" filter="url(#mistBlur)"/>
  <path d="M0 620 Q 340 475 690 565 T 1310 510 T 1600 595 L1600 1067 L0 1067 Z" fill="#1D3549"/>
  <rect x="0" y="575" width="1600" height="150" fill="url(#mist)" filter="url(#mistBlur)"/>
  <path d="M0 735 Q 290 610 610 685 T 1240 625 T 1600 715 L1600 1067 L0 1067 Z" fill="#132A2E"/>
  <path d="M0 845 Q 420 740 820 820 T 1600 775 L1600 1067 L0 1067 Z" fill="#0B191B"/>
  <path d="M0 950 Q 240 870 500 945 T 1080 905 T 1600 960 L1600 1067 L0 1067 Z" fill="#060D0E"/>
</svg>"##;

pub const DEMO_SVG_PRAIA_MIST: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1067" width="1600" height="1067">
  <defs>
    <linearGradient id="coastSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1E293B"/>
      <stop offset="48%" stop-color="#644A68"/>
      <stop offset="82%" stop-color="#E8998D"/>
      <stop offset="100%" stop-color="#FDE2B8"/>
    </linearGradient>
    <linearGradient id="seaLong" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#38667A"/>
      <stop offset="40%" stop-color="#2A7B88"/>
      <stop offset="76%" stop-color="#A7D8DE"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <filter id="silk"><feGaussianBlur stdDeviation="16"/></filter>
  </defs>
  <rect width="1600" height="530" fill="url(#coastSky)"/>
  <rect x="0" y="520" width="1600" height="547" fill="url(#seaLong)"/>
  <rect x="0" y="512" width="1600" height="16" fill="#FDE68A" opacity="0.55" filter="url(#silk)"/>
  <g fill="#F8FAFC" opacity="0.58" filter="url(#silk)">
    <ellipse cx="480" cy="760" rx="460" ry="44"/>
    <ellipse cx="1090" cy="835" rx="520" ry="52"/>
    <ellipse cx="760" cy="935" rx="680" ry="48"/>
  </g>
  <path d="M120 960 Q 210 730 390 770 Q 480 810 530 980 Z" fill="#11161F"/>
  <path d="M1040 990 Q 1160 695 1375 745 Q 1500 790 1560 1010 Z" fill="#0D1219"/>
  <path d="M690 835 Q 760 760 850 785 Q 905 815 925 870 Z" fill="#171E29"/>
</svg>"##;
