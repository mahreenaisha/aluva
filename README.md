# Aluva: CNS readiness and fatigue check

Aluva is an offline-first Android and iOS app that tells you how ready your brain is right now. It combines your recent sleep and schedule with a 60-second (or 3-minute) reaction test and on-device eye tracking, then gives a clear verdict:

- **Athlete mode:** Push heavy, Technique only, or Deload, plus your best training window for the next 24 hours.
- **Duty mode** (pilots, drivers, shift crews): Fit, Caution, or Unfit, plus the hour when microsleep risk is highest.

Everything runs on the phone. No video is recorded or uploaded.

> **Status:** hackathon build. The Expo/React Native app, scoring engine, unit/Monte Carlo simulation suite (`11` test files, `103` tests), and Android native `@aluva/face-landmarker` module (MediaPipe + Kotlin + Nitro) are compiled and verified on a physical Android device. The Swift iOS implementation in `modules/face-landmarker/ios/` is written and pending iOS device testing. If camera tracking is unavailable or skipped, the app runs using reaction time and schedule (or reaction time alone before sleep is logged).

---

## Contents

- [Quick start](#quick-start)
- [Running on a phone](#running-on-a-phone)
- [Demo mode for presentations](#demo-mode-for-presentations)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [How the score works](#how-the-score-works)
- [Working on the native module](#working-on-the-native-module)
- [Troubleshooting](#troubleshooting)
- [Privacy](#privacy)
- [License](#license)

---

## Quick start

**Requirements**

- Node.js 20 or newer (developed on Node 24)
- npm (the repo uses `package-lock.json`)
- An [Expo account](https://expo.dev/signup) for cloud builds with EAS, or local Android Studio / Xcode for native builds
- An Android phone (Android 9.0 / API 28 or newer) or an iPhone (iOS 16 or newer)

**Install**

```bash
git clone git@github.com:mahreenaisha/aluva.git
cd aluva
npm install
```

`.npmrc` sets `legacy-peer-deps=true`, so a plain `npm install` works without extra flags.

**Check everything works**

```bash
npm run check   # typecheck + lint + unit & simulation tests
```

---

## Running on a phone

Aluva uses native modules (`react-native-vision-camera`, `@aluva/face-landmarker` / MediaPipe, `react-native-mmkv`), so it **does not run in Expo Go**. You need a custom development or release build.

### 1. Build the development app (once)

You can build in the cloud with EAS (no Android Studio or Xcode needed):

```bash
npx eas-cli@latest login
npm run build:dev            # Android APK, development profile
```

When the build finishes, EAS gives you a link and QR code to install the APK on your phone.

If you have Android Studio or Xcode installed locally, you can build directly instead:

```bash
npm run android   # or: npm run ios
```

You only need to rebuild when native code or native dependencies change. JavaScript changes reload through Metro.

### 2. Start the dev server

```bash
npm start
```

Open the **Aluva (Dev)** app on your phone and scan the QR code or pick the dev server. Phone and computer must be on the same network.

### 3. Build a standalone Android release APK

With EAS in the cloud:

```bash
npm run build:preview
```

Or locally with the Android SDK (recommended single-worker Gradle flags for stability):

```bash
cd android
./gradlew assembleRelease --no-daemon --no-parallel --max-workers=1
```

The standalone APK is output at `android/app/build/outputs/apk/release/app-release.apk`.

---

## Demo mode for presentations

Demo mode gives repeatable results on stage without needing camera framing, lighting, or real sleep deprivation.

1. Open **Settings** and turn on **Demo mode**.
2. Still in **Settings → Demo**, tap **Demo presets** (this also unlocks shift templates in Duty schedule).
3. Pick a preset:

| Preset | Mode | Simulated clock | Expected result |
| --- | --- | --- | --- |
| Rested athlete | Athlete | 16:30 | Green, Push heavy |
| Overtrained lifter | Athlete | 17:00 | Amber, Technique only |
| Loco pilot, 3rd night turn | Duty | 21:45 | Red, Unfit (includes a microsleep) |

Each preset offers two ways to run:

- **Replay scripted:** plays a seeded session in about 7 seconds and scores it through the real analyzers. The result is identical every time.
- **Run live:** you take the real check, scored against the preset's 72-hour schedule and simulated clock.

Tap **Exit** on the Home Demo banner (or turn **Demo mode** off in **Settings**) to return to your live schedule. Scripted demo checks stay hidden in **History** unless **Demo mode** is enabled.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the Metro dev server (`expo start --dev-client`) |
| `npm run android` / `npm run ios` | Build and run locally (needs Android Studio or Xcode) |
| `npm run build:dev` | EAS cloud build, development APK (`APP_VARIANT=development`) |
| `npm run build:preview` | EAS cloud build, standalone preview APK |
| `npm test` | Run Vitest unit and simulation tests once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run typecheck` | TypeScript typecheck (`tsc --noEmit`) |
| `npm run lint` | ESLint via `expo lint` |
| `npm run check` | Typecheck, lint, and tests together |
| `npm run codegen:native` | Regenerate Nitro bindings (`modules/face-landmarker`) |

To add a dependency, use `npx expo install <package>` so Expo selects SDK-compatible versions.

---

## Website

The landing page in `website/` is deployed to GitHub Pages with `.github/workflows/pages.yml`. Every push to `main` that changes `website/` redeploys it; you can also start a deploy from the Actions tab (`workflow_dispatch`). The site lives at <https://mahreenaisha.github.io/aluva/>.

Pages must be enabled once for the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Enabling it requires repository admin access; the workflow's `GITHUB_TOKEN` cannot create the Pages site on its own.

The download buttons point at the newest GitHub Release asset named `aluva.apk`, so publishing a release updates the download without changing the page.

---

## Project structure

```text
aluva/
├── src/
│   ├── app/                      Screens (Expo Router: each file is a route)
│   │   ├── _layout.tsx             Root Stack navigator, SplashOverlay, safe areas
│   │   ├── index.tsx               Home: today's dial, 24 h outlook, schedule card, start check
│   │   ├── onboarding.tsx          Mode, privacy, camera permission (lands on Home)
│   │   ├── schedule.tsx            72 h dual-track timeline, sleep/training/duty editor
│   │   ├── check/precheck.tsx      Instructions, 60 s / 3 min toggle, camera toggle
│   │   ├── check/run.tsx           Face framing, then 60 s or 3 min test runner
│   │   ├── result/[id].tsx         Verdict, notes, sub-score breakdown, telemetry, 3-min retest
│   │   ├── history.tsx             7- and 30-day trend chart and full check log
│   │   └── settings.tsx            Mode, default length, camera/HUD, tier, baseline, face ID, demo, data
│   │
│   ├── core/                     Pure TypeScript scoring engine (no React Native imports)
│   │   ├── params.ts               Every tunable constant, in one place
│   │   ├── circadianEngine.ts      Sleep pressure, body clock, inertia, sleep debt (null if no sleep)
│   │   ├── peakWindow.ts           Peak training window, microsleep risk window
│   │   ├── pvtAnalyzer.ts          Reaction-time & Go/No-Go scoring, personal baseline
│   │   ├── telemetryAccumulator.ts PERCLOS, blinks, microsleeps, head nods, liveness
│   │   ├── faceSignature.ts        Geometric facial signature comparison (anti-spoof)
│   │   ├── readinessFusion.ts      Combines sub-scores, overrides, empty-schedule re-weighting, duty cap
│   │   ├── scheduleDraft.ts        Draft model, entry validation, 24 h / 2-edit lock rules
│   │   ├── demoPresets.ts          Three seeded demo scenarios
│   │   └── __tests__/              Unit tests + Monte Carlo reliability simulation
│   │
│   ├── runner/                   Test execution & persistence glue
│   │   ├── useTestMachine.ts       UI-thread worklet state machine (stimulus timing, taps)
│   │   ├── useOcularSession.ts     Camera samples, device-tier benchmark, dynamic downgrade
│   │   ├── FramingOverlay.tsx      Face oval positioning overlay & lighting guidance
│   │   ├── Hud.tsx                 Optional live telemetry strip (EAR, confidence, last RT)
│   │   ├── StimulusLayer.tsx       PVT dot and Go/No-Go corner targets
│   │   ├── ScriptedReplay.tsx      7 s scripted demo replay
│   │   ├── openResult.ts           Stack cleanup & unique run entry keys
│   │   ├── finalize.ts             Scores run, saves session, updates baseline & identity profile
│   │   └── __tests__/              Finalization & MMKV persistence tests
│   │
│   ├── vision/                   Camera, MediaPipe bridge, and device tier classification
│   ├── storage/                  MMKV stores (sessions index/details, device baseline, face profile)
│   ├── state/                    Zustand app store (persisted v3 schema), clock and context hooks
│   ├── components/               HistoryChart, OutlookSummary, PresetSheet, ReadinessGuide, SplashOverlay
│   └── ui/                       Design system: light/dark circadian palette, Text, Button, charts, sheets
│
├── modules/face-landmarker/      Native MediaPipe plugin for VisionCamera
│   ├── src/specs/                Nitro interface (TypeScript)
│   ├── android/                  Kotlin implementation
│   ├── ios/                      Swift implementation
│   ├── assets/                   Bundled face_landmarker.task model
│   └── nitrogen/generated/       Generated Nitro bindings (do not edit manually)
│
├── website/                      Static landing page, deployed to GitHub Pages
├── assets/                       App icons, adaptive icon layers, splash backdrop, Inter fonts
├── app.config.ts                 Expo config (permissions, SplashScreen, build properties)
└── eas.json                      EAS build profiles (development, preview, production)
```

`android/` and `ios/` folders are generated at build time (Continuous Native Generation). Do not edit them by hand for config changes; update `app.config.ts` instead.

---

## How the score works

Each check runs across three phases on a white screen that also illuminates your face. Two durations are supported:

- **60-second check** (default): 5 s calibration → 45 s reaction test (PVT) → 10 s corner Go/No-Go targets.
- **3-minute deep check / retest** (`DEEP_TIMELINE`, selectable in **Settings**, **Pre-check**, or from an **Amber** result): 5 s calibration → 165 s PVT → 10 s Go/No-Go for tighter RT variance and 3× eye telemetry.

Three sub-scores are combined:

| Sub-score | Source | Weight with camera | Weight without camera |
| --- | --- | --- | --- |
| Schedule | Last 72 h of sleep, training or duty | 35% | 45% |
| Reaction | Reaction test & Go/No-Go vs. personal baseline | 35% | 55% |
| Eyes | Eye closure (PERCLOS), microsleeps, head nods | 30% | – |

Key rules and guardrails:

- **No phantom score on empty schedules:** fresh installs start empty. Until at least one sleep episode is logged, **Home** and **Schedule** hide the schedule score (`—`), and checks leave `Schedule` at 0% weight—scoring from reaction time and eye tracking instead.
- **Duty hard Red:** any microsleep (eyes closed ≥ 500 ms), high PERCLOS (≥ 15%), 4+ lapses, failed liveness, or a face profile mismatch forces **Red (Unfit)**.
- **Athlete guard:** a single mild flag caps the verdict at **Amber**; **Red (Deload)** requires either two channels agreeing (eyes + reaction, or reaction + low schedule) or severe metrics (2+ microsleeps, PERCLOS ≥ 25%, or 6+ lapses).
- **Short-test damping:** fewer than 8 usable reaction trials shrinks the reaction weight and shifts the remainder to schedule.
- **Noise floor:** slowing of ≤ 30 ms vs. baseline is not penalized, and lapses are counted once rather than folded into median RT.
- **Duty camera cap & identity check:** without trustworthy camera evidence, the best Duty verdict is **Caution**. Your first live camera check enrolls an on-device geometric face signature (`identityStore`) so later Duty checks catch swap-outs (`Reset face profile` in **Settings** clears it).
- **Schedule anti-tampering lock:** logged sleep, training, and duty entries allow up to **2 edits** within **24 hours** of creation before locking.
- **Personal baseline:** tracks the faster half of recent clean checks on your device model (`deviceKey`), blending with a tier-specific prior for the first 3 sessions.

Bands: **Green** ≥ 75, **Amber** 50–74, **Red** < 50. All constants live in [`src/core/params.ts`](src/core/params.ts).

### Device tiers

On your first camera check, Aluva benchmarks MediaPipe landmark latency over 24 frames and assigns a tier:

| Tier | Camera | Used for |
| --- | --- | --- |
| A | 30 fps, GPU | Fast phones |
| B | 20 fps, CPU | Mid-range |
| C | 15 fps, lower resolution | Budget phones |
| D | No camera | Too slow |

If thermal throttling slows inference mid-test, the session steps down cleanly. You can reset and re-measure from **Settings → This device**.

---

## Working on the native module

The face tracker is a [Nitro](https://nitro.margelo.com/) hybrid object that VisionCamera calls on each camera frame. It returns a compact flat array (face status, timing, upright image aspect, `(x, y, z)` coordinates for 19 requested landmarks, and the 4×4 head-pose matrix), never image buffers.

- Interface: `modules/face-landmarker/src/specs/FaceLandmarker.nitro.ts`
- After changing the interface, regenerate bindings and rebuild the native binary:

  ```bash
  npm run codegen:native
  npm run build:dev   # or npm run android
  ```

- Model: `modules/face-landmarker/assets/face_landmarker.task` (MediaPipe Face Landmarker float16, ~3.8 MB), bundled on both platforms.

---

## Troubleshooting

**The app opens in Expo Go and crashes or shows a red screen.**
Expo Go cannot load custom native modules (`VisionCamera`, `@aluva/face-landmarker`, `MMKV`). Install a build from `npm run build:dev` or `npm run android`.

**The dev app can't find the dev server.**
Ensure phone and computer share the same network, or run `npx expo start --dev-client --tunnel`.

**Camera permission was skipped or blocked and I want to turn it back on.**
Open **Settings → Use camera** (or tap **Open system settings** on Pre-check / Onboarding). When Android/iOS blocks re-prompting, Aluva takes you straight to the system App Settings page to grant Camera access, and enables the switch automatically when you return.

**The camera check says "Looking for your face".**
Use even, front-facing light and hold the phone at eye level about a forearm away, or tap **Continue without camera** / **Start anyway**.

**Results look off after switching phones.**
Baselines are keyed per phone model (`deviceKey`) and calibrate across 3 clean checks. You can also tap **Settings → Reset baseline**.

**`npm install` fails with peer dependency errors.**
Verify `.npmrc` contains `legacy-peer-deps=true`.

**Expo config or dependency mismatch.**
Run `npx expo-doctor`.

---

## Privacy

- Camera frames are analyzed in memory on-device and discarded immediately; no video or photos are stored.
- Release Android builds explicitly block `INTERNET`, `RECORD_AUDIO`, and `SYSTEM_ALERT_WINDOW` permissions in `app.config.ts`.
- All sessions, baseline stats, face signatures, and schedule logs stay in local MMKV storage. **Settings → Delete all data** wipes everything.

Aluva is a screening aid, not a medical device. Always follow your operator's fatigue-management rules.

## License

[MIT](LICENSE)
