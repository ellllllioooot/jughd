// Tunable detection config. Every entry cites its source (constitution III:
// threshold config entries are verified by web/tests/content.test.ts).
export type Category = "NECK" | "SHOULDER" | "SLOUCH" | "LEAN";

export interface Citation {
  source: string;
  reference: string;
  url: string;
}

export interface CategoryThreshold {
  category: Category;
  /** deviation (dimensionless torso-normalized units) that starts a sustained deviation */
  thetaHigh: number;
  /** recovery threshold — hysteresis: thetaLow = 0.7 * thetaHigh (FR-006) */
  thetaLow: number;
  /** deviation must hold this long before an alert (FR-006) */
  sustainMs: number;
  /** after an alert, the category re-alerts only after recovery or this cooldown */
  cooldownMs: number;
  citation: Citation;
}

export const HANSRAJ_2014: Citation = {
  source: "hansraj-2014",
  reference:
    'Hansraj KK, "Assessment of Stresses in the Cervical Spine Caused by Posture and Position of the Head," Surg Technol Int. 2014;25:277–279',
  url: "https://pubmed.ncbi.nlm.nih.gov/25393825/",
};

export const NIOSH_97_141: Citation = {
  source: "niosh-97-141",
  reference:
    "DHHS (NIOSH) Publication No. 97-141, Musculoskeletal Disorders and Workplace Factors (1997)",
  url: "https://www.cdc.gov/niosh/docs/97-141/",
};

export const RULA_1993: Citation = {
  source: "rula-1993",
  reference:
    'McAtamney L, Corlett EN, "RULA: a survey method for the investigation of work-related upper limb disorders," Appl Ergon. 1993;24(2):91–99',
  url: "https://doi.org/10.1016/0003-6870(93)90080-S",
};

// long enough that reaching for something never alerts (spec 003 §2); turning to someone is
// gated by head yaw in the engine. 20 s let real slouches through (2026-12-11 sessions)
const SUSTAIN_MS = 10_000;
const COOLDOWN_MS = 60_000;

function threshold(
  category: Category,
  thetaHigh: number,
  citation: Citation
): CategoryThreshold {
  return {
    category,
    thetaHigh,
    thetaLow: thetaHigh * 0.7, // θ_low = 0.7·θ_high hysteresis (research §2)
    sustainMs: SUSTAIN_MS,
    cooldownMs: COOLDOWN_MS,
    citation,
  };
}

/** Per-category thresholds, relative to each user's calibrated baseline. */
export const THRESHOLDS: Record<Category, CategoryThreshold> = {
  // neck shortening, head pitch, head moving forward of the shoulders
  NECK: threshold("NECK", 0.1, HANSRAJ_2014),
  // shoulder-line tilt / shoulders narrowing while the head stays put (rounding)
  SHOULDER: threshold("SHOULDER", 0.1, NIOSH_97_141),
  // leaning toward the screen / sliding down in the chair
  SLOUCH: threshold("SLOUCH", 0.12, NIOSH_97_141),
  // whole upper body leaning to one side, radians. RULA scores any trunk side-bend as a risk;
  // shortcut: 10° is a camera-visibility heuristic, not a cited cut-off; revisit with verdict data
  LEAN: threshold("LEAN", (10 * Math.PI) / 180, RULA_1993),
};

/** Category order: the first deviating one names the posture state. */
export const CATEGORIES = Object.keys(THRESHOLDS) as Category[];

/**
 * Extra head flexion (degrees, vs calibration) that equals the NECK threshold:
 * cervical load rises steeply from 15° of flexion (HANSRAJ_2014).
 */
export const NECK_FLEXION_DEG = 15;

/**
 * Head tilted toward a shoulder (degrees, vs calibration and the shoulder line) that equals the
 * NECK threshold. RULA_1993 scores any neck side-bend as added risk.
 * shortcut: 15° mirrors NECK_FLEXION_DEG for webcam noise, not a cited cut-off; revisit with verdicts
 */
export const NECK_TILT_DEG = 15;

export const JASCHINSKI_1991: Citation = {
  source: "jaschinski-kruza-1991",
  reference:
    'Jaschinski-Kruza W, "Eyestrain in VDU users: viewing distance and the resting position of ocular muscles," Hum Factors. 1991;33(1):69–83',
  url: "https://pubmed.ncbi.nlm.nih.gov/2037310/",
};

export const PATEL_1991: Citation = {
  source: "patel-1991",
  reference:
    'Patel S, Henderson R, Bradley L, Galloway B, Hunter L, "Effect of visual display unit use on blink rate and tear stability," Optom Vis Sci. 1991;68(11):888–892',
  url: "https://pubmed.ncbi.nlm.nih.gov/1766652/",
};

export const CHU_2014: Citation = {
  source: "chu-2014",
  reference:
    'Chu CA, Rosenfield M, Portello JK, "Blink patterns: reading from a computer screen versus hard copy," Optom Vis Sci. 2014;91(3):297–302',
  url: "https://pubmed.ncbi.nlm.nih.gov/24413278/",
};

export const THORP_2014: Citation = {
  source: "thorp-2014",
  reference:
    'Thorp AA, Kingwell BA, Owen N, Dunstan DW, "Breaking up workplace sitting time with intermittent standing bouts improves fatigue and musculoskeletal discomfort in overweight/obese office workers," Occup Environ Med. 2014;71(11):765–771',
  url: "https://pubmed.ncbi.nlm.nih.gov/25168375/",
};

/** Movement break (spec 003 §7): the study switched between sitting and standing every 30 minutes. */
export const MOVE_BREAK = { seatedMinutes: 30, citation: THORP_2014 } as const;

/** Eye metrics (spec 002). Distance is an estimate (see face.ts), so the nudge is experimental. */
export const EYE = {
  /** eyestrain is greater at 50 cm than at 100 cm; preferred distances 51–99 cm */
  tooCloseCm: 50,
  tooCloseSustainMs: 30_000,
  tooCloseCooldownMs: 10 * 60_000,
  tooCloseCitation: JASCHINSKI_1991,
  /** blink rate falls roughly fivefold during screen work */
  blinkRateCitation: PATEL_1991,
  /** incomplete blinks are more frequent on screens than on paper */
  incompleteBlinkCitation: CHU_2014,
};
