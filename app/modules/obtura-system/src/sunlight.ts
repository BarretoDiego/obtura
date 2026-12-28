import type { LightPhase, SolarWindow, SunlightLocation, SunlightSnapshot } from './types.ts';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;

/** Default coordinates: São Paulo (Centro / Av. Paulista), BRT (UTC-3). */
export const SAO_PAULO_LOCATION: SunlightLocation = {
  name: 'São Paulo',
  latitude: -23.5505,
  longitude: -46.6333,
  timezoneOffsetMinutes: -180,
};

function toJulianDay(date: Date): number {
  return date.getTime() / MS_PER_DAY + 2440587.5;
}

function normalizeDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * NOAA solar geometry parameters for a given Julian century T (from J2000.0).
 */
function solarParameters(julianDay: number): {
  declinationRad: number;
  equationOfTimeMin: number;
} {
  const t = (julianDay - 2451545.0) / 36525.0;
  const geomMeanLongDeg = normalizeDegrees(280.46646 + t * (36000.76983 + t * 0.0003032));
  const geomMeanAnomDeg = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentEarthOrbit = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  const anomRad = geomMeanAnomDeg * DEG2RAD;
  const sunEqOfCtr =
    Math.sin(anomRad) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * anomRad) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * anomRad) * 0.000289;

  const sunTrueLongDeg = geomMeanLongDeg + sunEqOfCtr;
  const omega = 125.04 - 1934.136 * t;
  const sunAppLongDeg = sunTrueLongDeg - 0.00569 - 0.00478 * Math.sin(omega * DEG2RAD);

  const meanObliqEclipticDeg =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliqCorrDeg = meanObliqEclipticDeg + 0.00256 * Math.cos(omega * DEG2RAD);
  const obliqCorrRad = obliqCorrDeg * DEG2RAD;

  const declinationRad = Math.asin(Math.sin(obliqCorrRad) * Math.sin(sunAppLongDeg * DEG2RAD));

  const y = Math.tan(obliqCorrRad / 2) ** 2;
  const l0Rad = geomMeanLongDeg * DEG2RAD;
  const eqOfTimeRad =
    y * Math.sin(2 * l0Rad) -
    2 * eccentEarthOrbit * Math.sin(anomRad) +
    4 * eccentEarthOrbit * y * Math.sin(anomRad) * Math.cos(2 * l0Rad) -
    0.5 * y * y * Math.sin(4 * l0Rad) -
    1.25 * eccentEarthOrbit * eccentEarthOrbit * Math.sin(2 * anomRad);

  const equationOfTimeMin = 4 * RAD2DEG * eqOfTimeRad;
  return { declinationRad, equationOfTimeMin };
}

/**
 * Computes solar elevation and azimuth angles (degrees) at a specific instant and location.
 */
export function calculateSolarPosition(
  date: Date,
  latitude: number,
  longitude: number,
): { elevationDeg: number; azimuthDeg: number } {
  const jd = toJulianDay(date);
  const { declinationRad, equationOfTimeMin } = solarParameters(jd);

  const utcMinutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60 +
    date.getUTCMilliseconds() / 60_000;

  const trueSolarTimeMin = (((utcMinutes + equationOfTimeMin + 4 * longitude) % 1440) + 1440) % 1440;
  const hourAngleDeg = trueSolarTimeMin / 4 < 0 ? trueSolarTimeMin / 4 + 180 : trueSolarTimeMin / 4 - 180;
  const hourAngleRad = hourAngleDeg * DEG2RAD;
  const latRad = latitude * DEG2RAD;

  const cosZenith = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(latRad) * Math.sin(declinationRad) +
        Math.cos(latRad) * Math.cos(declinationRad) * Math.cos(hourAngleRad),
    ),
  );
  const zenithRad = Math.acos(cosZenith);
  const rawElevationDeg = 90 - zenithRad * RAD2DEG;

  // Approximate atmospheric refraction correction when sun is near/above horizon
  let refractionDeg = 0;
  if (rawElevationDeg > -0.575) {
    const tanEl = Math.tan(rawElevationDeg * DEG2RAD);
    if (rawElevationDeg > 85) {
      refractionDeg = 0;
    } else if (rawElevationDeg > 5) {
      refractionDeg = (58.1 / tanEl - 0.07 / tanEl ** 3 + 0.000086 / tanEl ** 5) / 3600;
    } else {
      refractionDeg =
        (1735 +
          rawElevationDeg *
            (-518.2 + rawElevationDeg * (103.4 + rawElevationDeg * (-12.79 + rawElevationDeg * 0.711)))) /
        3600;
    }
  }

  const sinZenith = Math.sin(zenithRad);
  let azimuthDeg = 180;
  if (Math.abs(sinZenith) > 1e-6 && Math.abs(Math.cos(latRad)) > 1e-6) {
    const cosAz = Math.max(
      -1,
      Math.min(
        1,
        (Math.sin(latRad) * cosZenith - Math.sin(declinationRad)) / (Math.cos(latRad) * sinZenith),
      ),
    );
    const baseAz = Math.acos(cosAz) * RAD2DEG;
    azimuthDeg = hourAngleDeg > 0 ? normalizeDegrees(baseAz + 180) : normalizeDegrees(540 - baseAz);
  }

  return {
    elevationDeg: Number((rawElevationDeg + refractionDeg).toFixed(2)),
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
  };
}

/**
 * Formats a Date into HH:MM using a fixed timezone offset (minutes from UTC),
 * ensuring deterministic formatting across devices and Node test runners.
 */
export function formatLocalTime(date: Date | null, timezoneOffsetMinutes: number): string {
  if (!date) return '--:--';
  const shifted = new Date(date.getTime() + timezoneOffsetMinutes * MS_PER_MINUTE);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTimeWindow(
  start: Date | null,
  end: Date | null,
  timezoneOffsetMinutes: number,
): string {
  if (!start || !end) return '--:-- – --:--';
  return `${formatLocalTime(start, timezoneOffsetMinutes)} – ${formatLocalTime(end, timezoneOffsetMinutes)}`;
}

/**
 * Computes the UTC Date when the sun crosses a target solar altitude (degrees)
 * before or after solar noon on the local calendar date of `localDateMidnightUtcMs`.
 */
function solveAltitudeCrossing(
  localDateMidnightUtcMs: number,
  timezoneOffsetMinutes: number,
  latitude: number,
  longitude: number,
  targetElevationDeg: number,
  isMorning: boolean,
): Date | null {
  // Start at local solar noon estimate (12:00 local)
  const localNoonApprox = new Date(localDateMidnightUtcMs + 12 * 3_600_000);
  const jdNoon = toJulianDay(localNoonApprox);
  const { declinationRad, equationOfTimeMin } = solarParameters(jdNoon);

  // Solar noon in minutes from UTC midnight for this local date
  const solarNoonUtcMin = 720 - 4 * longitude - equationOfTimeMin;
  const solarNoonLocalMin = solarNoonUtcMin + timezoneOffsetMinutes;

  const latRad = latitude * DEG2RAD;
  const targetZenithRad = (90 - targetElevationDeg) * DEG2RAD;

  const cosHourAngle =
    (Math.cos(targetZenithRad) - Math.sin(latRad) * Math.sin(declinationRad)) /
    (Math.cos(latRad) * Math.cos(declinationRad));

  if (cosHourAngle < -1 || cosHourAngle > 1) {
    return null;
  }

  const hourAngleDeg = Math.acos(cosHourAngle) * RAD2DEG;
  const crossingLocalMin = isMorning
    ? solarNoonLocalMin - 4 * hourAngleDeg
    : solarNoonLocalMin + 4 * hourAngleDeg;

  const firstEstimate = new Date(localDateMidnightUtcMs + crossingLocalMin * MS_PER_MINUTE);

  // One refinement pass using exact solar parameters at the crossing instant
  const refined = solarParameters(toJulianDay(firstEstimate));
  const refinedSolarNoonLocalMin = 720 - 4 * longitude - refined.equationOfTimeMin + timezoneOffsetMinutes;
  const refinedCosHa =
    (Math.cos(targetZenithRad) - Math.sin(latRad) * Math.sin(refined.declinationRad)) /
    (Math.cos(latRad) * Math.cos(refined.declinationRad));
  if (refinedCosHa < -1 || refinedCosHa > 1) {
    return firstEstimate;
  }
  const refinedHaDeg = Math.acos(refinedCosHa) * RAD2DEG;
  const refinedLocalMin = isMorning
    ? refinedSolarNoonLocalMin - 4 * refinedHaDeg
    : refinedSolarNoonLocalMin + 4 * refinedHaDeg;

  return new Date(localDateMidnightUtcMs + refinedLocalMin * MS_PER_MINUTE);
}

function getLocalMidnightUtcMs(date: Date, timezoneOffsetMinutes: number): number {
  const localMs = date.getTime() + timezoneOffsetMinutes * MS_PER_MINUTE;
  const localDate = new Date(localMs);
  const localMidnightUtc = Date.UTC(
    localDate.getUTCFullYear(),
    localDate.getUTCMonth(),
    localDate.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return localMidnightUtc - timezoneOffsetMinutes * MS_PER_MINUTE;
}

function phaseLabel(phase: LightPhase): string {
  switch (phase) {
    case 'blue_hour_morning':
      return 'Blue Hour · Amanhecer';
    case 'golden_hour_morning':
      return 'Golden Hour · Manhã';
    case 'daylight':
      return 'Luz Plena';
    case 'golden_hour_evening':
      return 'Golden Hour · Tarde';
    case 'blue_hour_evening':
      return 'Blue Hour · Crepúsculo';
    case 'night':
    default:
      return 'Noturna · Neon SP';
  }
}

function photographyTip(phase: LightPhase): string {
  switch (phase) {
    case 'blue_hour_morning':
      return 'Céu azul profundo e ruas calmas · 1/60s, ISO 400–800, WB 4200K.';
    case 'golden_hour_morning':
      return 'Luz quente rasante · ótimo para contraluz na Paulista e silhuetas em 69mm.';
    case 'daylight':
      return 'Sol alto e sombras duras · experimente Rua Snap 2.5m, 1/1000s e -0.7 EV.';
    case 'golden_hour_evening':
      return 'Ouro urbano entre prédios · RAW+JPG com -0.3 EV para proteger altas luzes.';
    case 'blue_hour_evening':
      return 'Equilíbrio perfeito entre céu cobalto e neons · preset Noite SP 800T.';
    case 'night':
    default:
      return 'Foco em letreiros, reflexos e faróis · 1/60s, ISO 1600, WB 3200K.';
  }
}

function makeWindow(start: Date | null, end: Date | null, tzOffsetMin: number): SolarWindow {
  return {
    start,
    end,
    label: formatTimeWindow(start, end, tzOffsetMin),
  };
}

/**
 * Computes complete photographic light windows (Sunrise, Morning/Evening Golden Hour,
 * Morning/Evening Blue Hour, Sunset, Solar Noon, current phase & countdown) for São Paulo
 * or any custom GPS coordinates.
 */
export function calculateSunlightSnapshot(
  date: Date = new Date(),
  location: SunlightLocation = SAO_PAULO_LOCATION,
): SunlightSnapshot {
  const { latitude, longitude, timezoneOffsetMinutes } = location;
  const localMidnightUtcMs = getLocalMidnightUtcMs(date, timezoneOffsetMinutes);

  const localNoonApprox = new Date(localMidnightUtcMs + 12 * 3_600_000);
  const { equationOfTimeMin } = solarParameters(toJulianDay(localNoonApprox));
  const solarNoonLocalMin = 720 - 4 * longitude - equationOfTimeMin + timezoneOffsetMinutes;
  const solarNoon = new Date(localMidnightUtcMs + solarNoonLocalMin * MS_PER_MINUTE);

  // Standard photographic solar altitude thresholds:
  // -6°: civil twilight (Blue Hour boundary)
  // -0.833°: geometric sunrise / sunset (with refraction & solar disc radius)
  // +6°: Golden Hour upper boundary
  const civilDawn = solveAltitudeCrossing(
    localMidnightUtcMs,
    timezoneOffsetMinutes,
    latitude,
    longitude,
    -6.0,
    true,
  );
  const sunrise = solveAltitudeCrossing(
    localMidnightUtcMs,
    timezoneOffsetMinutes,
    latitude,
    longitude,
    -0.833,
    true,
  );
  const morningGoldenEnd = solveAltitudeCrossing(
    localMidnightUtcMs,
    timezoneOffsetMinutes,
    latitude,
    longitude,
    6.0,
    true,
  );
  const eveningGoldenStart = solveAltitudeCrossing(
    localMidnightUtcMs,
    timezoneOffsetMinutes,
    latitude,
    longitude,
    6.0,
    false,
  );
  const sunset = solveAltitudeCrossing(
    localMidnightUtcMs,
    timezoneOffsetMinutes,
    latitude,
    longitude,
    -0.833,
    false,
  );
  const civilDusk = solveAltitudeCrossing(
    localMidnightUtcMs,
    timezoneOffsetMinutes,
    latitude,
    longitude,
    -6.0,
    false,
  );

  const morningBlueHour = makeWindow(civilDawn, sunrise, timezoneOffsetMinutes);
  const morningGoldenHour = makeWindow(sunrise, morningGoldenEnd, timezoneOffsetMinutes);
  const eveningGoldenHour = makeWindow(eveningGoldenStart, sunset, timezoneOffsetMinutes);
  const eveningBlueHour = makeWindow(sunset, civilDusk, timezoneOffsetMinutes);

  const { elevationDeg, azimuthDeg } = calculateSolarPosition(date, latitude, longitude);
  const nowMs = date.getTime();
  const isMorningHalf = nowMs < solarNoon.getTime();

  let currentPhase: LightPhase = 'night';
  if (elevationDeg >= 6.0) {
    currentPhase = 'daylight';
  } else if (elevationDeg >= -0.833) {
    currentPhase = isMorningHalf ? 'golden_hour_morning' : 'golden_hour_evening';
  } else if (elevationDeg >= -6.0) {
    currentPhase = isMorningHalf ? 'blue_hour_morning' : 'blue_hour_evening';
  } else {
    currentPhase = 'night';
  }

  // Pick the most relevant active or upcoming window to display in the Mission & Light widget
  let activeWindowLabel = eveningGoldenHour.label;
  let nextHighlightLabel = 'Golden Hour';
  let nextHighlightAt: Date | null = null;

  if (currentPhase === 'blue_hour_morning') {
    activeWindowLabel = morningBlueHour.label;
    nextHighlightLabel = 'Golden Hour Manhã';
    nextHighlightAt = morningGoldenHour.start;
  } else if (currentPhase === 'golden_hour_morning') {
    activeWindowLabel = morningGoldenHour.label;
    nextHighlightLabel = 'Fim da Golden Hour';
    nextHighlightAt = morningGoldenHour.end;
  } else if (currentPhase === 'daylight') {
    activeWindowLabel = eveningGoldenHour.label;
    nextHighlightLabel = 'Golden Hour Tarde';
    nextHighlightAt = eveningGoldenHour.start;
  } else if (currentPhase === 'golden_hour_evening') {
    activeWindowLabel = eveningGoldenHour.label;
    nextHighlightLabel = 'Blue Hour';
    nextHighlightAt = eveningBlueHour.start;
  } else if (currentPhase === 'blue_hour_evening') {
    activeWindowLabel = eveningBlueHour.label;
    nextHighlightLabel = 'Noite SP 800T';
    nextHighlightAt = eveningBlueHour.end;
  } else {
    // Night: point to today's morning golden hour if before dawn, otherwise tomorrow's
    if (morningBlueHour.start && nowMs < morningBlueHour.start.getTime()) {
      activeWindowLabel = morningGoldenHour.label;
      nextHighlightLabel = 'Blue Hour Amanhã';
      nextHighlightAt = morningBlueHour.start;
    } else {
      const tomorrowMidnightMs = localMidnightUtcMs + MS_PER_DAY;
      const tomorrowBlueStart = solveAltitudeCrossing(
        tomorrowMidnightMs,
        timezoneOffsetMinutes,
        latitude,
        longitude,
        -6.0,
        true,
      );
      const tomorrowSunrise = solveAltitudeCrossing(
        tomorrowMidnightMs,
        timezoneOffsetMinutes,
        latitude,
        longitude,
        -0.833,
        true,
      );
      const tomorrowGoldenEnd = solveAltitudeCrossing(
        tomorrowMidnightMs,
        timezoneOffsetMinutes,
        latitude,
        longitude,
        6.0,
        true,
      );
      activeWindowLabel = formatTimeWindow(tomorrowSunrise, tomorrowGoldenEnd, timezoneOffsetMinutes);
      nextHighlightLabel = 'Blue Hour Amanhã';
      nextHighlightAt = tomorrowBlueStart;
    }
  }

  const minutesUntilNextHighlight =
    nextHighlightAt !== null
      ? Math.max(0, Math.round((nextHighlightAt.getTime() - nowMs) / MS_PER_MINUTE))
      : null;

  return {
    location,
    timestamp: date,
    solarElevationDeg: elevationDeg,
    solarAzimuthDeg: azimuthDeg,
    solarNoon,
    sunrise,
    sunset,
    morningBlueHour,
    morningGoldenHour,
    eveningGoldenHour,
    eveningBlueHour,
    currentPhase,
    phaseLabelPtBr: phaseLabel(currentPhase),
    activeWindowLabel,
    nextHighlightLabel,
    minutesUntilNextHighlight,
    photographyTipPtBr: photographyTip(currentPhase),
  };
}

/**
 * Formats a human-readable PT-BR countdown string for the Mission & Light widget.
 */
export function formatLightCountdownPtBr(snapshot: SunlightSnapshot): string {
  const mins = snapshot.minutesUntilNextHighlight;
  if (mins === null) {
    return snapshot.photographyTipPtBr;
  }
  if (mins < 60) {
    return `${snapshot.nextHighlightLabel} em ${mins} min · Sol ${snapshot.solarElevationDeg.toFixed(1)}°`;
  }
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${snapshot.nextHighlightLabel} em ${hours}h${String(rem).padStart(2, '0')} · Sol ${snapshot.solarElevationDeg.toFixed(1)}°`;
}
