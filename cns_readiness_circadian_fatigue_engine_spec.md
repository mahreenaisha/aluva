# Project Specification: Zero-Hardware CNS Readiness & Circadian Fatigue Engine

> **Document Purpose:** Master architectural, mathematical, and product blueprint designed as a context specification for AI coding editors (Cursor, Antigravity IDE, Windsurf, Copilot, Codex) to scaffold and build the MVP.

---

## 1. Product Vision & Strategic Positioning

### 1.1 Core Value Proposition
A **free, open-source, sub-10 MB, offline-first Central Nervous System (CNS) Readiness & Fatigue Detection application** that runs on entry-level smartphones (₹7,000+ Android/iOS/Web PWA) with **zero external wearables or sensors**.

It bridges two previously siloed domains using a single physiological engine:
1. **Sports & Fitness Recovery (Primary Theme Anchor):** Replaces expensive wearable readiness subscriptions (WHOOP, Oura, Garmin) for grassroots athletes, lifters, and runners by measuring daily CNS freshness, optimal circadian training windows, and hidden overtraining.
2. **Safety-Critical Shift Operations (High-Impact Scale Mode):** Applies the exact same core engine to shift-work rosters—specifically **Indian Railways Loco Pilots** (Crew Management System logs)—to detect cumulative circadian sleep debt and microsleep risk before duty sign-on, where statutory rest hours on paper fail to reflect biological recovery.

### 1.2 Why This Architecture Wins
* **Zero Cloud Video / Privacy-First:** All camera inference runs locally on-device. Raw video frames are discarded in RAM immediately after landmark extraction; only scalar metrics (EAR, blink duration, reaction latency) are stored locally.
* **85% Deterministic, 15% Lightweight Vision Bridge:** No black-box LLM wrappers. The core scheduling/circadian model and reaction-time analytics are 100% deterministic equations. A tiny quantized on-device neural network (`~1–3.7 MB`) acts strictly as a geometric sensor bridge to extract eyelid and iris coordinates.
* **Hardware-Failure Resilient:** Includes a live confidence-score gate. If ambient lighting, glare, or glasses degrade ocular tracking, the system seamlessly falls back to touchscreen Psychomotor Vigilance + Go/No-Go + Schedule scoring without crashing or hallucinating metrics.
* **Honest Clinical Positioning:** Framed as a **60-Second Rapid CNS Readiness Screen** (designed for daily zero-friction habit adherence before a workout or shift), with an optional 3-minute PVT-B deep retest when Amber flags appear.

---

## 2. Dual-Mode Product Architecture

Both modes share **one unified mathematical and testing core**, separated cleanly at onboarding and output presentation:

| Dimension | Mode A: Athlete & Lifter Readiness *(Default)* | Mode B: Critical Shift / Rail Ops *(Expansion)* |
| :--- | :--- | :--- |
| **Target User** | Runners, strength athletes, combat sports, college teams without wearables. | Indian Railways Loco Pilots, bus/fleet operators, night-shift staff. |
| **User Incentive** | Wants accurate results to avoid injury/overtraining and time PRs. | May try to mask fatigue to avoid losing trip allowance (requires anti-spoofing). |
| **Schedule / Load Input** | Sleep onset/wake times + previous day's session RPE (1–10) & duration. | Shift duty logs (e.g., CMS sign-on/sign-off timestamps, night-duty turns). |
| **60s Active Screen** | Unified 60s **PVT-B + Go/No-Go + Camera Ocular Telemetry**. | Unified 60s **PVT-B + Go/No-Go + Camera Ocular Telemetry + Iris Liveness**. |
| **Primary Outputs** | • **CNS Readiness Score (0–100%)**<br>• **Circadian Peak Training Window** (e.g., *16:30–19:00 for max power/PRs*)<br>• **Training Prescription** (*Push Heavy / Technique Only / Deload*) | • **Duty Clearance Verdict** (*FIT / CAUTION / UNFIT*)<br>• **Predicted Microsleep Risk Window** during upcoming duty leg<br>• **Countermeasure Protocol** (*Co-pilot cross-check / Mandatory rest*) |

---

## 3. Recommended Tech Stack (Sub-10 MB Offline-First)

* **Framework:** Expo (TypeScript) + `react-native-vision-camera` + JSI Frame Processor calling MediaPipe LiteRT / TFLite `FaceLandmarker`
* **Storage:** `expo-sqlite` / MMKV for zero-latency local read/write
* **Vision Inference:** `@mediapipe/tasks-vision` (WASM + WebGL/WebGPU) using `face_landmarker.task` (`float16` 3.76 MB or `INT8` quantized ~1 MB)
* **Local Persistence:** IndexedDB (`idb-keyval` or Dexie.js) for 7-day personal baseline storage
* **Charts & Telemetry HUD:** Lightweight SVG / Canvas 2D waveform plots (no heavy charting bloat)
* **Offline Capability:** Vite PWA Service Worker caching WASM binaries and `.task` model locally

---

## 4. On-Device ML Model Specification

Only **one** ML task is required: **Google MediaPipe Face Landmarker**.

* **Pipeline Internals:**
  1. `face_detector` (BlazeFace Short-Range, `128×128` input): Locates face bounding box (~230 KB).
  2. `face_landmarks_detector` (FaceMesh V2, `256×256` ROI input): Outputs **478 3D facial & iris landmarks** (`x, y, z` normalized coordinates) (~2.55 MB `float16` / ~750 KB `INT8`).
  3. *Optimization:* Set `outputFaceBlendshapes: false` to skip loading the 955 KB blendshape sub-model; compute eyelid closure directly via deterministic Euclidean geometry on the 478 landmarks.
* **Runtime Configuration:**
  * `runningMode: "VIDEO"` (or `"LIVESTREAM"` on native mobile)
  * `numFaces: 1`
  * `minFaceDetectionConfidence: 0.6`
  * `minTrackingConfidence: 0.6`

---

## 5. Mathematical Specifications (100% Deterministic Core)

### 5.1 Biomathematical Circadian & Sleep Reservoir Model (Two-Process / SAFTE-Inspired)

Models biological readiness $E(t) \in [0, 100]$ at any timestamp $t$ (in hours) using three coupled deterministic processes: **Homeostatic Sleep Reservoir $R(t)$**, **Circadian Oscillator $C(t)$**, and **Sleep Inertia $I(t)$**.

#### A. Homeostatic Sleep Reservoir $R(t)$
Let $R_{\max} = 100$ (fully rested reservoir capacity).
* **During Wakefulness** ($\Delta t$ hours awake):
  $$R(t + \Delta t) = \max\Big(0,\; R(t) - k_{\text{deplete}} \cdot \big(1 + \alpha_{\text{load}} \cdot L_{\text{prev}}\big) \cdot \Delta t\Big)$$
  * $k_{\text{deplete}} \approx 3.125\text{ units/hour}$ (depletes ~50 units over 16 hours awake).
  * $L_{\text{prev}} \in [0, 1]$: Normalized physical exertion load (Athlete Mode: `RPE * duration / 600`; Duty Mode: `0.25` for night/irregular turns, `0.0` for standard day duty).
  * $\alpha_{\text{load}} \approx 0.25$: Exertion depletion multiplier.

* **During Sleep** ($\Delta t$ hours asleep, modulated by circadian sleep quality $Q_c(t)$):
  $$R(t + \Delta t) = R_{\max} - \big(R_{\max} - R(t)\big) \cdot e^{-k_{\text{recover}} \cdot Q_c(t) \cdot \Delta t}$$
  * $k_{\text{recover}} \approx 0.28\text{ hr}^{-1}$ (8 hours of aligned night sleep restores ~89% of deficit).
  * **Circadian Sleep Efficiency $Q_c(t) \in [0.65, 1.0]$:** Penalizes daytime sleep (e.g., a loco pilot sleeping at 11:00 AM after a night freight run):
    $$Q_c(t) = 0.825 - 0.175 \cdot \cos\left(\frac{2\pi (h(t) - \phi_{\text{sleep}})}{24}\right)$$
    where $h(t) \in [0, 24)$ is local solar hour and $\phi_{\text{sleep}} = 3.0$ (peak sleep efficiency at 03:00 AM; lowest at 15:00 PM).

#### B. 24-Hour Circadian Rhythm $C(t)$
Models natural alertness peaks (late morning & early evening) and troughs (Window of Circadian Low, 02:00–05:00 AM):
$$C(t) = A_1 \cos\left(\frac{2\pi (h(t) - \phi_1)}{24}\right) + A_2 \cos\left(\frac{4\pi (h(t) - \phi_2)}{24}\right)$$
* $A_1 = 10.0$, $\phi_1 = 17.0$ (primary circadian alertness acrophase at 17:00)
* $A_2 = 3.5$, $\phi_2 = 10.5$ (secondary late-morning peak + post-lunch dip harmonic)

#### C. Sleep Inertia $I(t)$
Transient grogginess immediately after waking ($t_{\text{wake}}$):
$$I(t) = \begin{cases} I_0 \cdot e^{-(t - t_{\text{wake}}) / \tau_I} & \text{if } t \ge t_{\text{wake}} \\ 0 & \text{otherwise} \end{cases}$$
* $I_0 = 15.0\text{ units}$, $\tau_I = 0.5\text{ hours}$ (dissipates within ~90 minutes of waking).

#### D. Baseline Schedule Readiness Score $S_{\text{schedule}}(t)$
$$S_{\text{schedule}}(t) = \text{clamp}_{0, 100}\Big(R(t) + C(t) - I(t)\Big)$$

---

### 5.2 Camera Ocular Telemetry Geometry (MediaPipe 478 Landmarks)

#### A. Eye Aspect Ratio (EAR)
Using standard MediaPipe FaceMesh eyelid landmark indices:
* **Left Eye:** $P_1 = 33$ (outer), $P_2 = 160$, $P_3 = 158$, $P_4 = 133$ (inner), $P_5 = 153$, $P_6 = 144$
* **Right Eye:** $P_1 = 362$ (inner), $P_2 = 385$, $P_3 = 387$, $P_4 = 263$ (outer), $P_5 = 373$, $P_6 = 380$

$$\text{EAR} = \frac{\|P_2 - P_6\|_2 + \|P_3 - P_5\|_2}{2 \cdot \|P_1 - P_4\|_2}$$
$$\text{EAR}_{\text{avg}} = \frac{\text{EAR}_{\text{left}} + \text{EAR}_{\text{right}}}{2}$$

#### B. Personal Calibration & PERCLOS (P80)
* **Seconds 0–5 Calibration:** Record median open-eye $\text{EAR}_{\text{open}}$ while user looks at center fixation cross.
* **P80 Closure Threshold:** $\text{EAR}_{\text{thresh}} = 0.20 \cdot \text{EAR}_{\text{open}}$ (80% eyelid closure).
* **PERCLOS (%):**
  $$\text{PERCLOS} = 100 \times \frac{N_{\text{frames}}(\text{EAR}_{\text{avg}} < \text{EAR}_{\text{thresh}})}{N_{\text{valid\_frames}}}$$
* **Blink Duration & Microsleep Flag:** Track contiguous durations $\Delta t_{\text{closed}}$ where $\text{EAR}_{\text{avg}} < \text{EAR}_{\text{thresh}}$:
  * Normal blink: $100\text{–}300\text{ ms}$
  * Sluggish/fatigued blink: $300\text{–}500\text{ ms}$
  * **Microsleep event:** $\Delta t_{\text{closed}} \ge 500\text{ ms}$ (triggers immediate severe fatigue penalty).

#### C. Saccadic Eye Velocity & Liveness Check (Seconds 50–60)
* Track iris center landmarks (`468` left iris, `473` right iris) normalized by inter-ocular distance $D_{\text{iod}} = \|P_{33} - P_{263}\|_2$.
* When target jumps horizontally/vertically across screen corners, measure peak normalized angular velocity $v_{\text{saccade}} = \max(\Delta x_{\text{iris}} / \Delta t)$ and gaze correlation $r_{\text{gaze}}$ with target coordinates.
* **Anti-Spoofing Gate (Duty Mode):** If target jumps $\ge 3$ times and $r_{\text{gaze}} < 0.45$, flag `LIVENESS_FAILED` (prevents photo spoofing or looking away).

#### D. Head Pitch Drift
* Compute vertical ratio between nose tip (`1`), forehead (`10`), and chin (`152`). Flag rapid downward pitch spikes (`> 12°` drop followed by snap-back) as **head-nod events**.

---

### 5.3 Non-Camera Psychomotor Vigilance (PVT-B) & Go/No-Go Math

* **Duration:** 60 seconds total (Seconds 5–50: pure PVT-B; Seconds 50–60: Go/No-Go + Saccade jumps).
* **Inter-Stimulus Interval (ISI):** Uniform random delay $\text{ISI} \in [1200\text{ ms}, 3800\text{ ms}]$.
* **Timing Precision:** Use `performance.now()` monotonic high-resolution timestamps.
* **Device & Personal Normalization:**
  * Every user maintains a rolling 7-day baseline median reaction time $\text{RT}_{\text{base}}$ on their specific device (eliminates ₹7k Android vs. flagship iPhone touch-digitizer latency bias).
  * **Relative Slowing:** $\Delta \text{RT} = \text{RT}_{\text{median}} - \text{RT}_{\text{base}}$
  * **Attention Lapse:** Any trial with $\text{RT} > \max(500\text{ ms},\; \text{RT}_{\text{base}} + 180\text{ ms})$.
  * **False Start:** Tap before stimulus onset or $\text{RT} < 100\text{ ms}$.
  * **Go/No-Go Commission Error:** Tapping on a red decoy stimulus (20% probability in final 10s).

---

### 5.4 Sensor Fusion & Final Readiness Scoring

#### Step 1: Compute Sub-Scores ($0\text{–}100$, higher = fresher)
1. **Schedule Score ($S_{\text{sched}}$):** Directly from Section 5.1D.
2. **PVT / Cognitive Score ($S_{\text{pvt}}$):**
   $$S_{\text{pvt}} = \text{clamp}_{0, 100}\Big(100 - 0.6 \cdot \max(0, \Delta \text{RT}) - 12 \cdot N_{\text{lapses}} - 10 \cdot N_{\text{commission}} - 5 \cdot N_{\text{false\_starts}}\Big)$$
3. **Ocular CNS Score ($S_{\text{ocular}}$):**
   $$S_{\text{ocular}} = \text{clamp}_{0, 100}\Big(100 - 4.5 \cdot \max(0, \text{PERCLOS} - 4) - 35 \cdot N_{\text{microsleeps}} - 15 \cdot N_{\text{head\_nods}}\Big)$$

#### Step 2: Confidence-Weighted Fusion
Let $w_{\text{cam}} = \text{valid\_frames} / \text{total\_frames}$.
* **If $w_{\text{cam}} \ge 0.60$ (Good Camera Tracking):**
  $$S_{\text{final}} = 0.35 \cdot S_{\text{sched}} + 0.35 \cdot S_{\text{pvt}} + 0.30 \cdot S_{\text{ocular}}$$
* **If $w_{\text{cam}} < 0.60$ (Low Light / Glare / Camera Blocked Fallback):**
  $$S_{\text{final}} = 0.45 \cdot S_{\text{sched}} + 0.55 \cdot S_{\text{pvt}}$$
  *(Display badge: `"Ocular confidence low — scored via PVT + Circadian Engine"`)*

#### Step 3: Hard Safety Overrides & Thresholds
Regardless of weighted average, trigger automatic downgrade if acute CNS failure occurs:
* **Hard RED Override:** $N_{\text{microsleeps}} \ge 1$ OR $\text{PERCLOS} \ge 15\%$ OR $N_{\text{lapses}} \ge 4$.
* **Verdict Bands:**
  * **GREEN (`75–100`):** Peak CNS readiness. *(Athlete: Cleared for heavy PRs/sprints | Duty: Fit for duty)*
  * **AMBER (`50–74`):** Moderate fatigue / masked sleep debt. *(Athlete: Technique/sub-maximal session | Duty: Caution — assign co-pilot cross-check & 3-min retest)*
  * **RED (`0–49`):** High CNS exhaustion / microsleep risk. *(Athlete: Active recovery/deload | Duty: Unfit for safety-critical duty — mandatory rest)*

---

## 6. Unified 60-Second UX & Stage Demo Flow

```text
[00s ── 05s]  CALIBRATION
              • Front camera locks face mesh & baseline open EAR
              • Displays pre-computed Circadian Reservoir % from schedule
              
[05s ── 50s]  ACTIVE PVT-B + PASSIVE OCULAR TELEMETRY
              • User taps random green stimuli as fast as possible
              • Background loop logs EAR, PERCLOS, blink duration, head pitch
              
[50s ── 60s]  GO / NO-GO + SACCADIC EYE VELOCITY FINALE
              • Targets jump to screen corners (tests horizontal/vertical saccades)
              • 20% Red decoys test prefrontal impulse inhibition
              
[60s]         INSTANT READINESS VERDICT + LIVE TELEMETRY BREAKDOWN
              • Shows Score (0–100), Green/Amber/Red badge, 24h Circadian Curve,
                and actionable Athlete or Railway Duty recommendation.
```

### Hackathon Judge Demo Controls (Must Include in MVP)
Include a subtle **"Demo Presets"** drawer on the home screen so you can demonstrate edge cases live in 10 seconds:
1. **`Preset 1: Rested Athlete (Peak Phase)`** — 8h aligned sleep, low RPE $\rightarrow$ tests live on stage $\rightarrow$ **GREEN**.
2. **`Preset 2: Overtrained Lifter (Masked Fatigue)`** — High weekly RPE + 5.5h sleep, fast taps but sluggish saccades $\rightarrow$ **AMBER (Deload)**.
3. **`Preset 3: Loco Pilot (3 consecutive night freight turns, 16h daytime rest)`** — Legally rested on paper, circadian trough at 03:00 AM + simulated 600 ms microsleep $\rightarrow$ **RED (Unfit for Duty)**.

---

## 7. Recommended Repository & File Structure

```text
cns-readiness-engine/
├── public/
│   ├── models/
│   │   └── face_landmarker.task        # Local offline MediaPipe model (~3.7 MB)
│   └── manifest.json                   # Offline PWA manifest
├── src/
│   ├── core/                           # 100% Pure Deterministic TypeScript (Zero UI/ML deps)
│   │   ├── circadianEngine.ts          # Two-process / SAFTE reservoir, circadian & inertia math
│   │   ├── ocularGeometry.ts           # EAR, P80 PERCLOS, blink duration, saccade & pitch math
│   │   ├── pvtAnalyzer.ts              # Device-normalized RT, lapses, Go/No-Go scoring
│   │   ├── readinessFusion.ts          # Confidence-gated fusion + hard safety overrides
│   │   └── demoPresets.ts              # Synthetic Athlete & Indian Railways CMS roster datasets
│   ├── vision/
│   │   └── faceLandmarkerService.ts    # MediaPipe Tasks-Vision singleton + frame loop
│   ├── storage/
│   │   └── baselineStore.ts            # IndexedDB rolling 7-day device baseline persistence
│   ├── components/
│   │   ├── ModeSwitcher.tsx            # Toggle: Athlete Mode vs. Critical Duty (Railways) Mode
│   │   ├── ScheduleInputForm.tsx       # Sleep/RPE input (Athlete) or Shift Roster log (Duty)
│   │   ├── ReadinessTestRunner.tsx     # Unified 60s Canvas/DOM PVT + live camera HUD
│   │   ├── LiveTelemetryHUD.tsx        # Real-time EAR waveform, confidence badge, RT readout
│   │   └── VerdictDashboard.tsx        # Score card, 24h circadian curve & action prescription
│   └── App.tsx
└── package.json
```

---

## 8. Implementation Milestones for AI Coding Agent

1. **Step 1 — Core Math & Unit Tests (`src/core/`):** Implement `circadianEngine.ts`, `ocularGeometry.ts`, `pvtAnalyzer.ts`, and `readinessFusion.ts` with deterministic unit tests verifying that 3 consecutive night shifts with daytime sleep yield a low reservoir score despite 16-hour rest intervals.
2. **Step 2 — MediaPipe Vision Service (`src/vision/`):** Bundle `face_landmarker.task` locally in `public/models/` so the app works 100% offline; expose a clean callback emitting `{ ear, isClosed, blinkDurationMs, irisPos, headPitch, confidence }` at 30 FPS.
3. **Step 3 — Unified 60s Test Runner (`ReadinessTestRunner.tsx`):** Build the state machine (`CALIBRATING -> PVT_ACTIVE -> SACCADE_GONOGO -> COMPLETE`) with monotonic `performance.now()` timing and automatic camera-confidence fallback.
4. **Step 4 — Dual-Mode Dashboard & Demo Presets:** Wire `Athlete Mode` and `Critical Duty (Indian Railways) Mode` to the exact same fusion output, adding the 24-hour circadian curve visualization and 1-click judge demo presets.


## 9. UI
design must be inspired from openAi's design philosophy which kinda is minimal with colors revolving around black and white and fonts as well...