<p align="center">
  <img src="assets/icon.png" width="88" alt="Aluva app icon" />
</p>

<h1 align="center">Aluva</h1>

<p align="center">
  <strong>A 60-second or 3-minute CNS readiness check that runs entirely on your phone.</strong><br />
  Sleep, training, and duty load + reaction time + on-device eye telemetry → a graded verdict.
</p>

<p align="center">
  <a href="https://mahreenaisha.github.io/aluva/"><img alt="Website" src="https://img.shields.io/badge/website-live-2ea043?style=flat-square"></a>
  <img alt="Android 9+" src="https://img.shields.io/badge/Android-9%2B-3DDC84?style=flat-square&logo=android&logoColor=white">
  <img alt="iOS 16+" src="https://img.shields.io/badge/iOS-16%2B-000000?style=flat-square&logo=apple&logoColor=white">
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo_SDK-58-000020?style=flat-square&logo=expo&logoColor=white">
  <img alt="100 tests passing" src="https://img.shields.io/badge/tests-100_passing-2ea043?style=flat-square">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square"></a>
</p>

<p align="center">
  <a href="https://github.com/mahreenaisha/aluva/releases/latest">Download APK</a> ·
  <a href="https://mahreenaisha.github.io/aluva/">Website</a> ·
  <a href="https://github.com/saqib40/nayaab-ads/blob/main/aluva/aluva-ad.mp4">Full demo</a>
</p>

Aluva replaces the lab-grade fatigue test with the phone already in your pocket. A check is a **60-second Psychomotor Vigilance Task (PVT)** plus a short **Go/No-Go** block, optionally paired with front-camera eye telemetry. Those acute signals are fused with the last **72 hours of sleep, training, or duty load**, compared against a **personal baseline calibrated on your own device**, and turned into a clear verdict.

Everything runs on the phone. Release Android builds do not even request the `INTERNET` permission.

https://github.com/user-attachments/assets/2fecaa22-f0f4-4543-8b18-c7899b743887

<p align="center"><sub>Two-minute demo. Rendered from the Remotion project in <a href="https://github.com/saqib40/nayaab-ads/tree/main/aluva">saqib40/nayaab-ads → aluva</a>.</sub></p>

---

<details>
<summary><strong>Contents</strong></summary>

- [What it returns](#what-it-returns)
- [Screenshots](#screenshots)
- [How a check works](#how-a-check-works)
- [Scoring model](#scoring-model)
- [Architecture](#architecture)
- [Quick start](#quick-start)
- [Running on a phone](#running-on-a-phone)
- [Demo data](#demo-data)
- [Build and release](#build-and-release)
- [Project structure](#project-structure)
- [Native face tracker](#native-face-tracker)
- [Testing and quality](#testing-and-quality)
- [Troubleshooting](#troubleshooting)
- [Privacy](#privacy)
- [Status](#status)
- [License](#license)

</details>

---

## What it returns

| Mode | Verdicts | Beyond the verdict |
| --- | --- | --- |
| **Athlete** | **Push heavy** (green) · **Technique only** (amber) · **Deload** (red) | 2.5-hour peak training window in the next 24 h |
| **Duty** (pilots, drivers, shift crews) | **Fit for duty** (green) · **Caution** (amber) · **Unfit for duty** (red) | Hour of highest microsleep risk |

Bands: **Green ≥ 75**, **Amber 50–74**, **Red < 50**. Every scoring constant lives in [`src/core/params.ts`](src/core/params.ts) and is pinned by tests.

---

## Screenshots

<table>
  <tr>
    <td align="center" width="25%" valign="bottom">
      <img src="website/media/home-current.png" width="140" alt="Home screen with readiness dial, peak window, and start check" /><br />
      <sub><b>Home</b></sub>
    </td>
    <td align="center" width="25%" valign="bottom">
      <img src="website/media/face-check.jpg" width="140" alt="Face check. Face found, hold this position, then start the check." /><br />
      <sub><b>Face check</b></sub>
    </td>
    <td align="center" width="25%" valign="bottom">
      <img src="website/media/sleep-training.jpg" width="140" alt="Schedule tab with sleep and training over the last 72 hours, editable and locked entries" /><br />
      <sub><b>Schedule</b></sub>
    </td>
    <td align="center" width="25%" valign="bottom">
      <img src="website/media/history.jpg" width="140" alt="Seven-day history chart and athlete check log" /><br />
      <sub><b>History</b></sub>
    </td>
  </tr>
</table>

---

## How a check works

The screen stays white during the test, so it also acts as the light source for the face camera.

| Phase | 60 s check | 3 min deep check | What is measured |
| --- | --- | --- | --- |
| Calibration | 5 s | 5 s | Tap baseline and camera framing |
| PVT | 45 s | 165 s | Median RT, lapses, false starts |
| Go/No-Go | 10 s | 10 s | Inhibitory control, commissions, omissions (20% no-go targets) |
| Ocular | continuous | continuous | PERCLOS, microsleeps, head nods, gaze, liveness |

The 3-minute variant is a PVT-B-style retest, selectable in **Settings**, at **Pre-check**, or after an amber result. The camera is optional: without it, scoring falls back to reaction time plus schedule, or reaction time alone before any sleep is logged.

### Reaction test

- Stimuli appear at random **1.2–3.8 s** intervals and time out as a lapse after **2 s**.
- A tap under **100 ms** counts as a false start; a response at or beyond `max(500 ms, baseline + 180 ms)` counts as a lapse.
- Penalties: **−0.6 per ms** of slowing outside a **30 ms** noise deadband, **−12 per lapse**, **−10 per commission**, **−8 per omission**, **−5 per false start**.
- Fewer than **8 usable trials** shrinks the reaction weight and shifts the remainder to schedule.

### Eye telemetry

MediaPipe returns a 478-point face mesh per frame. The native bridge copies only the landmarks the engine needs — no pixels cross into JavaScript. From those points Aluva derives:

- **PERCLOS** (fraction of time eyes are closed), with closure at **< 20%** of the calibrated open-eye aspect ratio.
- **Microsleeps** (eyes closed **≥ 500 ms**), head nods (**≥ 12°**), gaze shifts, and blink rate.
- **Liveness** from natural landmark jitter, plus a geometric **face signature** for duty identity checks.
- Camera confidence from frame coverage (0.7 coverage is needed for full confidence); below **0.6** confidence the camera channel is dropped and its weight is redistributed.

Penalties: **−35 per microsleep**, **−15 per head nod**, **−4.5 per PERCLOS point** above a 4% free allowance.

### Schedule model

The schedule channel is a compact two-process model, not a lookup table:

| Component | Mechanic | Key constants |
| --- | --- | --- |
| Homeostatic reservoir | Depletes while awake, recovers with quality-weighted sleep | 100 units, **−3.125/h** awake, **+0.28/h** asleep |
| Circadian drive | Two harmonics over local clock time | 10 @ 17:00 and 3.5 @ 10:30 |
| Sleep inertia | Temporary grogginess after waking | 15 points, **τ = 0.5 h** |
| Sleep debt | 72-hour effective-sleep deficit | 7.5 h/day (8 h athletes), **−1.5 pts/h**, cap 15 |
| Training load | RPE × minutes, exponentially decaying | normaliser 600, **τ = 36 h**, cap 1.5 |
| Peak window | Best 2.5 h block in the next 24 h | min schedule 60, 2 h before bed, 1 h after wake |

---

## Scoring model

```mermaid
flowchart LR
  subgraph capture["Capture (on device)"]
    direction TB
    pvt["PVT + Go/No-Go<br/>UI-thread worklet"]
    cam["Front camera<br/>VisionCamera -> MediaPipe"]
    sched["72 h schedule<br/>sleep · training · duty"]
  end

  pvt --> react["Reaction analyzer<br/>median RT · lapses · commissions"]
  cam --> eye["Ocular analyzer<br/>PERCLOS · microsleeps · gaze · liveness"]
  sched --> clock["Circadian + load model<br/>homeostatic · debt · inertia · decay"]

  react --> fusion["Readiness fusion<br/>weights · renormalisation · guardrails"]
  eye --> fusion
  clock --> fusion

  fusion --> verdict["Band + verdict<br/>+ 24 h outlook"]
  verdict --> store[("MMKV<br/>sessions · baseline · profile")]
```

**Fusion weights** adapt to what is trustworthy:

| Channel | Camera trusted | No camera / low confidence |
| --- | --- | --- |
| Schedule | 35% | 45% |
| Reaction | 35% | 55% |
| Ocular | 30% | — |

When no sleep has been logged, the schedule share is renormalised into the remaining channels instead of contributing a phantom score.

**Guardrails** keep a single noisy metric from deciding the verdict:

- **Duty hard red:** any microsleep, PERCLOS ≥ 15%, 4+ lapses, failed liveness, or a face-profile mismatch.
- **Athlete guard:** one mild flag caps the verdict at amber; red requires a severe signal (2+ microsleeps, PERCLOS ≥ 25%, 6+ lapses) or two channels agreeing.
- **Short-test damping:** reaction weight scales with usable trials below 8.
- **Noise floor:** slowing within 30 ms of baseline is not penalised, and lapses are not double-counted into median RT.
- **Schedule lock:** each sleep/training/duty entry accepts up to 2 edits within 24 hours.
- **Identity:** the first live camera check enrolls a geometric face signature; later duty checks catch a different person on the phone.

**Personal baseline.** Median RT is scored against the faster half of recent clean checks on the same device model, excluding erratic runs (lapses, IQR > 120 ms, or > 80 ms slower than the population prior). It blends with a tier-specific prior for the first three sessions.

---

## Architecture

The scoring engine is deliberately isolated from React Native:

| Layer | Location | Responsibility |
| --- | --- | --- |
| Screens | `src/app` | Expo Router routes: Home/Schedule/History tabs plus onboarding, check, result, settings |
| Test runner | `src/runner` | Reanimated worklet state machine, framing overlay, finalisation |
| Vision | `src/vision` | Camera session, MediaPipe bridge, tier benchmark, telemetry accumulation |
| Core | `src/core` | Pure TypeScript: circadian/load model, PVT and ocular analysers, fusion, validation |
| Storage | `src/storage` | MMKV stores for session index, session details, baseline, face profile |
| State | `src/state` | Zustand store with persisted schema v4 and clock hooks |
| UI | `src/ui`, `src/components` | Design system, charts, sheets, splash overlay |
| Native | `modules/face-landmarker` | Nitro hybrid object wrapping MediaPipe in Kotlin and Swift |

`src/core` has no React Native imports, so the model runs under plain Node in Vitest and in a Monte Carlo simulation without a device.

---

## Quick start

**Requirements**

- Node.js 20 or newer (developed on Node 25)
- npm (the repo uses `package-lock.json`)
- An [Expo account](https://expo.dev/signup) for EAS cloud builds, or Android Studio / Xcode for local native builds
- Android 9.0 (API 28) or newer, or iOS 16 or newer

```bash
git clone git@github.com:mahreenaisha/aluva.git
cd aluva
npm install
npm run check   # typecheck + lint + unit and simulation tests
```

`.npmrc` sets `legacy-peer-deps=true`, so a plain `npm install` works.

---

## Running on a phone

Aluva uses native modules (`react-native-vision-camera`, `@aluva/face-landmarker` / MediaPipe, `react-native-mmkv`), so it **does not run in Expo Go**.

### 1. Build the development app (once)

```bash
npx eas-cli@latest login
npm run build:dev            # Android APK, development profile
```

EAS returns a link and QR code for installing the dev client. With a local toolchain you can instead run `npm run android` or `npm run ios`. Rebuild only when native code or native dependencies change; JavaScript reloads through Metro.

### 2. Start the dev server

```bash
npm start
```

Open **Aluva (Dev)** on the phone and scan the QR code. Phone and computer must share a network, or use `npx expo start --dev-client --tunnel`.

### 3. Build a standalone Android release APK

```bash
npm run build:preview        # EAS, cloud
```

or locally:

```bash
cd android
./gradlew assembleRelease --no-daemon --no-parallel --max-workers=1
```

Output: `android/app/build/outputs/apk/release/app-release.apk`.

---

## Demo data

Demo data fills both modes with six days of realistic schedules and checks without touching your own records:

1. Open **Settings → Demo** and toggle **Demo data** on.
2. Switch between **Athlete** and **Duty** on **Home** (or in **Settings**) and inspect the 72-hour schedules, today's readiness dial, 24-hour curves, six-day check trends, and result breakdowns.
3. Toggle **Demo data** off to restore your exact previous drafts and check history.

Enabling the toggle snapshots your drafts and exports the full session log to a `demo.backup` MMKV key before replacing them; disabling it restores both. Nothing is deleted permanently.

---

## Build and release

| Target | Command | Output |
| --- | --- | --- |
| Development client | `npm run build:dev` | APK with dev client |
| Standalone preview | `npm run build:preview` | Sideloadable APK |
| Production (Play) | `npx eas-cli@latest build -p android --profile production` | Android App Bundle (`.aab`) |
| Local release | `./gradlew assembleRelease` | APK signed with the local config |

**Artifact size.** The universal release APK contains `arm64-v8a` and `armeabi-v7a` native libraries (104 MB download, ~99 MiB). The production profile builds an AAB, so Play can deliver a per-ABI split (~66 MB on a 64-bit phone). The current public sideload APK is built locally with `assembleRelease` and signed with the debug key; the EAS production profile is ready for Play App Signing but no Play build has shipped.

### Website

[`website/`](website) is a static landing page deployed to GitHub Pages by [`.github/workflows/pages.yml`](https://github.com/mahreenaisha/aluva/blob/main/.github/workflows/pages.yml). Every push to `main` that changes `website/**` redeploys it, and the workflow can also be dispatched manually from the Actions tab. The download buttons point at the newest GitHub Release asset named `aluva.apk`, so publishing a release updates the download without touching the page.

To publish a sideload build, bump the version in `package.json` and `app.config.ts`, build the local release APK, then create a GitHub Release tagged `v<version>` with the APK attached as `aluva.apk`. The `/releases/latest/download/aluva.apk` links resolve to the newest release, so no website deploy is needed.

Pages must be enabled once with **Settings → Pages → Build and deployment → Source: GitHub Actions**. That step needs repository admin access; the workflow's `GITHUB_TOKEN` cannot create the Pages site itself.

Live at <https://mahreenaisha.github.io/aluva/> · current build **[v0.2.1](https://github.com/mahreenaisha/aluva/releases/tag/v0.2.1)**.

---

## Project structure

```text
aluva/
├── src/
│   ├── app/                      Screens (Expo Router: each file is a route)
│   │   ├── _layout.tsx             Root Stack navigator, SplashOverlay, safe areas
│   │   ├── (tabs)/                 Bottom tabs (Home, Schedule, History)
│   │   │   ├── _layout.tsx         Tab navigator with AppTabBar
│   │   │   ├── index.tsx           Home: today's dial, check CTA, 24 h outlook, schedule card
│   │   │   ├── schedule.tsx        72 h dual-track timeline, sleep/training/duty editor
│   │   │   └── history.tsx         7- and 30-day trend chart and full check log
│   │   ├── onboarding.tsx          Mode, privacy, camera permission (lands on Home)
│   │   ├── check/precheck.tsx      Instructions, 60 s / 3 min toggle, camera toggle
│   │   ├── check/run.tsx           Face framing, then 60 s or 3 min test runner
│   │   ├── result/[id].tsx         Verdict, notes, sub-score breakdown, telemetry, 3-min retest
│   │   └── settings.tsx            Mode, default length, camera/HUD, tier, baseline, face ID, demo data, delete all data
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
│   │   ├── evaluate.ts             Runs one session through schedule, PVT, ocular, and fusion
│   │   ├── prescriptions.ts        Verdict copy and training/duty prescriptions
│   │   ├── pvtSchedule.ts          Stimulus plan generation and test timelines
│   │   ├── scriptedRun.ts          Seeded synthetic runs used by the demo seed and tests
│   │   ├── demoSeed.ts             Reversible Athlete & Duty sample schedules and checks
│   │   └── __tests__/              Unit tests + Monte Carlo reliability simulation
│   │
│   ├── runner/                   Test execution & persistence glue
│   │   ├── useTestMachine.ts       UI-thread worklet state machine (stimulus timing, taps)
│   │   ├── useOcularSession.ts     Camera samples, device-tier benchmark, dynamic downgrade
│   │   ├── useTestEnvironment.ts   Device, refresh rate, and environment sampling
│   │   ├── FramingOverlay.tsx      Face oval positioning overlay & lighting guidance
│   │   ├── Hud.tsx                 Optional live telemetry strip (EAR, confidence, last RT)
│   │   ├── StimulusLayer.tsx       PVT dot and Go/No-Go corner targets
│   │   ├── openResult.ts           Stack cleanup & unique run entry keys
│   │   ├── finalize.ts             Scores run, saves session, updates baseline & identity profile
│   │   └── __tests__/              Finalization & MMKV persistence tests
│   │
│   ├── vision/                   Camera, MediaPipe bridge, and device tier classification
│   ├── storage/                  MMKV stores (sessions index/details, device baseline, face profile)
│   ├── state/                    Zustand app store (persisted v4 schema), demo snapshot, context hooks
│   ├── components/               AppTabBar, HistoryChart, OutlookSummary, ReadinessGuide, SplashOverlay, shared Stat/Term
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
├── .github/workflows/pages.yml   Pages build and deploy
├── assets/                       App icons, adaptive icon layers, splash backdrop, Inter fonts
├── app.config.ts                 Expo config (permissions, SplashScreen, build properties)
└── eas.json                      EAS build profiles (development, preview, production)
```

`android/` and `ios/` are generated at build time (Continuous Native Generation). Configure native behavior in `app.config.ts` and plugins, not by hand in those folders.

---

## Native face tracker

The tracker is a [Nitro](https://nitro.margelo.com/) hybrid object that VisionCamera calls per frame. It returns a flat `number[]` — face status, inference timing, upright aspect, `(x, y, z)` for the requested landmarks, and the 4×4 head-pose matrix — never image buffers. Pixels are read in native code and stay there.

- Interface: `modules/face-landmarker/src/specs/FaceLandmarker.nitro.ts`
- Model: `modules/face-landmarker/assets/face_landmarker.task` (MediaPipe Face Landmarker float16, ~3.8 MB), bundled on both platforms
- After changing the interface, regenerate bindings and rebuild:

  ```bash
  npm run codegen:native
  npm run build:dev   # or npm run android
  ```

On the first camera check, Aluva benchmarks landmark latency over 40 frames:

| Tier | Camera configuration | Used for |
| --- | --- | --- |
| A | 30 fps, GPU, 480×640 | Fast phones |
| B | 20 fps, CPU, 480×640 | Mid-range |
| C | 15 fps, CPU, 360×480 | Budget phones |
| D | No camera | Reaction + schedule only |

If inference slows mid-test (thermal throttling), the session steps down instead of dropping frames silently. Reset and re-measure from **Settings → This device**.

---

## Testing and quality

```bash
npm run check   # typecheck + lint + Vitest
```

**100 tests across 11 files**, covering:

- the circadian/load model, PVT and ocular analysers, fusion guardrails, and schedule validation;
- device-tier classification and step-down behavior;
- finalisation and MMKV persistence paths;
- demo-data seeding, snapshot, and restore;
- a Monte Carlo simulation that checks verdict stability across noisy runs.

Tests pin the constants in `src/core/params.ts`. Change a threshold and the suite tells you what behavior moved.

---

## Troubleshooting

**Expo Go crashes or shows a red screen.**
Expo Go cannot load custom native modules (`VisionCamera`, `@aluva/face-landmarker`, `MMKV`). Install a development or release build.

**The dev app cannot find the dev server.**
Ensure phone and computer share a network, or run `npx expo start --dev-client --tunnel`.

**Camera permission was skipped or blocked.**
Open **Settings → Use camera**, or tap **Open system settings** on Pre-check / Onboarding. When the OS blocks re-prompting, Aluva opens the system App Settings page and re-enables the switch on return.

**The camera says "Looking for your face".**
Use even, front-facing light at eye level, about a forearm away. Or choose **Continue without camera**.

**Results look off after switching phones.**
Baselines are keyed per phone model and calibrate over three clean checks. Reset from **Settings → Reset baseline**.

**`npm install` fails with peer dependency errors.**
Verify `.npmrc` contains `legacy-peer-deps=true`.

**Expo config or dependency mismatch.**
Run `npx expo-doctor`.

---

## Privacy

- Camera frames are analysed in memory and discarded immediately; no video or photos are written to disk.
- Release Android builds block `INTERNET`, `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW`, and `WRITE_SETTINGS` in `app.config.ts`.
- Sessions, baselines, face signatures, and schedule logs stay in local MMKV storage. **Settings → Delete all data** wipes everything.
- There is no account, analytics SDK, or backend.

Aluva is a screening aid, not a medical device. Follow your operator's fatigue-management rules.

---

## Status

- **Android:** the full app, scoring engine, and Kotlin `@aluva/face-landmarker` module are compiled and verified on a physical device.
- **iOS:** the Swift implementation exists and the shared TypeScript layer is platform-neutral, but iOS device testing is still pending.
- **Camera:** optional on every check. Without it, the verdict uses reaction time and schedule.
- **Distribution:** website and public sideload release live; production AAB profile ready for Play.

---

## License

[MIT](LICENSE)
