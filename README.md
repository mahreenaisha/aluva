# Aluva: CNS readiness and fatigue check

Aluva is an offline-first Android and iOS app that tells you how ready your brain is right now. It combines your recent sleep and schedule with a 60-second reaction test and on-device eye tracking, then gives a clear verdict:

- **Athlete mode:** Push heavy, Technique only, or Deload, plus your best training window for the next 24 hours.
- **Duty mode** (pilots, drivers, shift crews): Fit, Caution, or Unfit, plus the hour when microsleep risk is highest.

Everything runs on the phone. No video is recorded or uploaded.

> **Status:** hackathon build. The JavaScript app, scoring core and tests are complete and verified. The native face-tracking module (MediaPipe, Kotlin and Swift) is written but has not yet been compiled or run on a device. If it fails to load, the app still works using reaction time and schedule only.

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

---

## Quick start

**Requirements**

- Node.js 20 or newer (developed on Node 24)
- npm (the repo uses `package-lock.json`)
- An [Expo account](https://expo.dev/signup) for cloud builds with EAS
- An Android phone (Android 9.0 or newer) or an iPhone (iOS 16 or newer)

**Install**

```bash
git clone git@github.com:mahreenaisha/aluva.git
cd aluva
npm install
```

`.npmrc` sets `legacy-peer-deps=true`, so a plain `npm install` works without extra flags.

**Check everything works**

```bash
npm run check   # typecheck + lint + unit tests
```

---

## Running on a phone

Aluva uses native modules (VisionCamera, MediaPipe, MMKV), so it **does not run in Expo Go**. You need a development build: a custom version of the app that loads your local JavaScript.

### 1. Build the development app (once)

You can build it in the cloud with EAS, which needs no Android Studio or Xcode:

```bash
npx eas-cli@latest login
npm run build:dev            # Android APK, development profile
```

When the build finishes, EAS gives you a link and QR code. Install the APK on your phone.

If you have Android Studio or Xcode installed, you can build locally instead:

```bash
npm run android   # or: npm run ios
```

You only need to rebuild when native code or native dependencies change. JavaScript changes reload instantly.

### 2. Start the dev server

```bash
npm start
```

Open the **Aluva (Dev)** app on your phone and scan the QR code, or pick the server from the list. The phone and computer must be on the same network.

### 3. Build a shareable preview APK

```bash
npm run build:preview
```

This produces a standalone release APK with no dev server needed, which is good for handing to judges or testers.

---

## Demo mode for presentations

Demo mode gives repeatable results on stage, with no camera, lighting or fatigue needed.

1. Open **Settings** and turn on **Demo mode**.
2. On **Home**, tap **Demo presets**.
3. Pick a preset:

| Preset | Mode | Simulated clock | Expected result |
| --- | --- | --- | --- |
| Rested athlete | Athlete | 16:30 | Green, Push heavy |
| Overtrained lifter | Athlete | 17:00 | Amber, Technique only |
| Loco pilot after 3 night turns | Duty | 21:45 | Red, Unfit (includes a microsleep) |

Each preset offers two buttons:

- **Replay scripted:** plays a seeded session in about 7 seconds and scores it with the real analyzers. The result is identical every time.
- **Run live:** you take the real test, scored against the preset's schedule and clock.

Tap **Exit** on the Home banner to return to your own schedule.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the Metro dev server for the development build |
| `npm run android` / `npm run ios` | Build and run locally (needs Android Studio or Xcode) |
| `npm run build:dev` | EAS cloud build, development APK |
| `npm run build:preview` | EAS cloud build, standalone preview APK |
| `npm test` | Run the unit tests once (Vitest) |
| `npm run test:watch` | Run the unit tests in watch mode |
| `npm run typecheck` | TypeScript, no emit |
| `npm run lint` | ESLint via `expo lint` |
| `npm run check` | Typecheck, lint and tests together |
| `npm run codegen:native` | Regenerate the native module bindings (Nitrogen) |

To add a dependency, use `npx expo install <package>` rather than `npm install`. It picks versions compatible with the Expo SDK.

---

## Project structure

```text
aluva/
├── src/
│   ├── app/                  Screens (Expo Router: each file is a route)
│   │   ├── _layout.tsx         Root navigator, providers
│   │   ├── index.tsx           Home: today's score, 24 h curve, start button
│   │   ├── onboarding.tsx      Mode, privacy, camera permission
│   │   ├── schedule.tsx        Sleep, training and duty-roster editor
│   │   ├── check/precheck.tsx  Instructions and camera choice
│   │   ├── check/run.tsx       Framing, then the 60 s test
│   │   ├── result/[id].tsx     Verdict, breakdown, telemetry
│   │   ├── history.tsx         7- and 30-day trend
│   │   └── settings.tsx        Mode, camera, device tier, baseline, demo, data
│   │
│   ├── core/                 Pure TypeScript scoring engine (no React Native imports)
│   │   ├── params.ts           Every tunable constant, in one place
│   │   ├── circadianEngine.ts  Sleep pressure, body clock, inertia, sleep debt
│   │   ├── peakWindow.ts       Peak training window, microsleep risk window
│   │   ├── pvtAnalyzer.ts      Reaction-time scoring, personal baseline
│   │   ├── telemetryAccumulator.ts  PERCLOS, blinks, microsleeps, nods, liveness
│   │   ├── readinessFusion.ts  Combines sub-scores, overrides, duty cap
│   │   ├── demoPresets.ts      The three demo scenarios
│   │   └── __tests__/          Unit tests
│   │
│   ├── runner/               The test itself
│   │   ├── useTestMachine.ts   UI-thread state machine (stimulus timing, taps)
│   │   ├── useOcularSession.ts Camera samples, device-tier benchmark, downgrade
│   │   └── ScriptedReplay.tsx  Demo replay
│   │
│   ├── vision/               Camera and face tracking (JS side)
│   ├── storage/              MMKV: sessions, device baseline
│   ├── state/                Zustand app store, clock and context hooks
│   ├── components/           App-level composite components
│   └── ui/                   Design system: theme, Text, Button, charts, sheet
│
├── modules/face-landmarker/  Native MediaPipe plugin for VisionCamera
│   ├── src/specs/            Nitro interface (TypeScript)
│   ├── android/              Kotlin implementation
│   ├── ios/                  Swift implementation
│   ├── assets/               Bundled face_landmarker.task model
│   └── nitrogen/generated/   Generated bindings (do not edit)
│
├── assets/                   Icons, splash, Inter font subset
├── app.config.ts             Expo config (permissions, plugins, build properties)
└── eas.json                  EAS build profiles
```

`android/` and `ios/` folders are generated at build time (Continuous Native Generation). Don't create or edit them by hand; change `app.config.ts` instead.

---

## How the score works

A check has three phases on one white screen, which doubles as a light for your face:

1. **Calibration** (0–5 s): measures your open-eye baseline and head position.
2. **Reaction test** (5–50 s): a dot appears at random intervals, and you tap as fast as you can. Slow responses (lapses) and early taps are counted.
3. **Corner targets** (50–60 s): targets jump between corners. Tap filled dots and skip hollow rings. This checks eye movement and impulse control.

Three sub-scores are combined:

| Sub-score | Source | Weight with camera | Weight without |
| --- | --- | --- | --- |
| Schedule | Last 72 h of sleep, training or duty | 35% | 45% |
| Reaction | Reaction test vs. your personal baseline | 35% | 55% |
| Eyes | Eye closure (PERCLOS), microsleeps, head nods | 30% | – |

Rules on top of the weighted score:

- **Duty hard Red:** any microsleep (eyes closed 500 ms or longer), high PERCLOS, or 4 or more lapses forces Red. Failed liveness or a face mismatch does too.
- **Athlete guard:** one of those signals alone caps the result at Amber. Red still happens when two channels agree (eyes and reaction, or reaction and a bad schedule), or when the signal is severe (2 microsleeps, PERCLOS at 25% or more, 6 or more lapses).
- **Short tests count for less.** Fewer than 8 usable taps cuts the reaction weight and gives the rest to the schedule, so a few lucky or unlucky taps cannot swing the verdict.
- **Noise floor:** slowing of 30 ms or less versus your baseline is not scored. A lapse is counted once, not also folded into the median.
- **Duty-mode cap:** without trustworthy camera evidence, the best Duty verdict is Caution. This stops someone covering the camera to hide fatigue.
- **Personal baseline:** the faster half of recent checks on this phone, with tired or erratic checks left out. For the first 3 clean checks, a device-class default is blended in. Athletes are scored against 8 h of effective sleep rather than 7.5 h, and a hard session still costs readiness the next day.

Bands: Green is 75 or above, Amber is 50–74, and Red is below 50. All thresholds live in `src/core/params.ts`.

### Device tiers

On the first camera check, the app measures how fast face tracking runs and picks a tier:

| Tier | Camera | Used for |
| --- | --- | --- |
| A | 30 fps, GPU | Fast phones |
| B | 20 fps, CPU | Mid-range |
| C | 15 fps, lower resolution | Budget phones |
| D | No camera | Too slow, or permission denied |

If the phone throttles during a test, the tier steps down. Re-measure from **Settings → This device**.

---

## Working on the native module

The face tracker is a [Nitro](https://nitro.margelo.com/) hybrid object that VisionCamera calls on each camera frame. It returns a compact array of 17 landmarks plus a head-pose matrix, never images.

- Interface: `modules/face-landmarker/src/specs/FaceLandmarker.nitro.ts`
- After changing the interface, regenerate the bindings and rebuild the dev app:

  ```bash
  npm run codegen:native
  npm run build:dev   # or npm run android
  ```

- The model is in `modules/face-landmarker/assets/face_landmarker.task` (MediaPipe, float16, about 3.8 MB). It's bundled into the app on both platforms.

---

## Troubleshooting

**The app opens in Expo Go and crashes or shows a red screen.**
Expo Go can't load the native modules. Install the development build from `npm run build:dev`.

**The dev app can't find the dev server.**
Make sure the phone and computer are on the same Wi-Fi network. Otherwise, run `npx expo start --dev-client --tunnel`.

**The camera check says "Looking for your face".**
Use even, front-facing light and hold the phone at eye level, about a forearm away. You can always choose **Continue without camera**.

**Results look off after switching phones.**
That's expected. The baseline is tied to each phone model and recalibrates over 3 checks. You can also reset it in Settings.

**`npm install` fails with peer dependency errors.**
Check that `.npmrc` exists with `legacy-peer-deps=true`.

**Something seems wrong with the Expo setup.**
Run `npx expo-doctor`.

---

## Privacy

- Camera frames are analysed in memory and discarded immediately.
- Release builds block the network, microphone and overlay permissions.
- All data (sessions, baseline, schedule) stays on the device in MMKV storage. **Settings → Delete all data** wipes it.

Aluva is a screening aid, not a medical device. Always follow your operator's fatigue-management rules.

## License

[MIT](LICENSE)
