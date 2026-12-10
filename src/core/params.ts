/**
 * Every tunable constant of the deterministic engine. Unit tests pin the
 * behaviour these values produce, so change them only together with tests.
 */
export const PARAMS = {
  reservoir: {
    max: 100,
    /** Starting reservoir at the beginning of a simulation window. */
    initial: 90,
    /** Units per hour awake (~50 units over 16 h). */
    kDeplete: 3.125,
    /** Exertion depletion multiplier. */
    alphaLoad: 0.25,
    /** Recovery rate per hour asleep (8 h aligned sleep restores ~89%). */
    kRecover: 0.28,
  },
  sleepQuality: {
    mid: 0.825,
    amplitude: 0.175,
    /** Local hour of peak sleep efficiency. */
    peakHour: 3.0,
  },
  circadian: {
    a1: 10.0,
    phi1: 17.0,
    a2: 3.5,
    phi2: 10.5,
  },
  inertia: {
    i0: 15.0,
    tauH: 0.5,
  },
  debt: {
    windowH: 72,
    /** Effective (quality-weighted) sleep needed per 24 h for duty / general use. */
    needPerDayH: 7.5,
    /**
     * Athletes are scored against 8 h of effective sleep. A clock 8 h night is
     * already ~7.8 h after circadian quality weighting, so this is a small bump
     * on a normal night and a real penalty on 6–7 h nights. (Many athletes need
     * 9 h+; that shows up once the logged nights actually fall short.)
     */
    athleteNeedPerDayH: 8,
    pointsPerHour: 1.5,
    maxPoints: 15,
  },
  load: {
    /** RPE * minutes that maps to a raw load of 1. */
    athleteNormaliser: 600,
    dutyNightLoad: 0.25,
    /** A duty leg counts as a night turn if it overlaps 00:00-06:00 by this much. */
    nightOverlapH: 1,
    /**
     * CNS cost of a session decays exponentially (time constant 36 h, gone
     * after 72 h) instead of vanishing at a 24 h cliff. Heavy lifting still
     * costs the next day.
     */
    tauH: 36,
    horizonH: 72,
    /** Two hard sessions can stack; a single huge session cannot run away. */
    cap: 1.5,
  },
  chronotype: {
    /** Nocturnal sleep must cover at least this much of 00:00–06:00 to count. */
    minNightOverlapH: 2,
    /** Ignore naps when estimating the body clock. */
    minSleepH: 4,
    /** Need this many real nights before shifting the population clock. */
    minNights: 2,
    /** Hours the phase may move from the 03:00 / 17:00 reference. */
    maxShiftH: 2.5,
  },
  simulation: {
    stepH: 0.25,
    historyH: 72,
    forecastH: 24,
  },
  peakWindow: {
    lengthH: 2.5,
    minSchedule: 60,
    bedtimeBufferH: 2,
    minAfterWakeH: 1,
  },
  ocular: {
    /** P80: closed when EAR < 20% of calibrated open EAR. */
    closedFraction: 0.2,
    sluggishBlinkMs: 300,
    microsleepMs: 500,
    /** Max gap of invalid frames tolerated inside one closure. */
    maxClosureGapMs: 250,
    headNodDeg: 12,
    headNodReturnDeg: 6,
    headNodMaxMs: 2000,
    gazeShiftThreshold: 0.35,
    livenessMinJumps: 3,
    livenessMinR: 0.45,
    /** Minimum fraction of expected frames needed for full camera confidence. */
    minCoverage: 0.7,
  },
  pvt: {
    isiMinMs: 1200,
    isiMaxMs: 3800,
    /** Stimulus auto-expires (counted as a lapse) after this long. */
    timeoutMs: 2000,
    falseStartMs: 100,
    lapseFloorMs: 500,
    lapseOverBaseMs: 180,
    populationBaseMs: 300,
    baselineMinSessions: 3,
    baselineWindowDays: 7,
    /** Sessions with more lapses than this are left out of the personal baseline. */
    baselineMaxLapses: 1,
    minValidTrials: 8,
    baselineMaxIqrMs: 120,
    baselineMaxAbovePriorMs: 80,
    /**
     * Noise floor for a ~60 s median (about 1.5 standard errors at n ≈ 12 and
     * an RT spread of ~40 ms). Slowing inside this band is not scored.
     */
    slowingDeadbandMs: 30,
  },
  goNoGo: {
    noGoProbability: 0.2,
    targetVisibleMs: 900,
    gapMinMs: 350,
    gapMaxMs: 650,
  },
  fusion: {
    camConfidenceMin: 0.6,
    withCamera: { schedule: 0.35, pvt: 0.35, ocular: 0.3 },
    withoutCamera: { schedule: 0.45, pvt: 0.55 },
    hardRed: { microsleeps: 1, perclos: 15, lapses: 4 },
    /**
     * Athlete mode will not force Red on one noisy channel. These thresholds
     * are severe enough to stand alone; anything milder needs a second signal
     * (eyes, lapses, or a schedule already under 50).
     */
    athleteSevere: { microsleeps: 2, perclos: 25, lapses: 6 },
    bands: { green: 75, amber: 50 },
  },
  scoring: {
    pvt: { perMsSlowing: 0.6, perLapse: 12, perCommission: 10, perFalseStart: 5, perOmission: 8 },
    ocular: { perclosFree: 4, perPerclos: 4.5, perMicrosleep: 35, perHeadNod: 15 },
  },
  timeline: {
    calibrationEndMs: 5000,
    pvtEndMs: 50000,
    totalMs: 60000,
    /** Deep retest: 3-minute PVT-B. */
    deepTotalMs: 180000,
  },
  identity: {
    minSamples: 10,
    maxDistance: 0.14,
  },
} as const;
