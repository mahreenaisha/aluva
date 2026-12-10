import { describe, expect, it } from 'vitest';
import { buildPresets } from '../demoPresets';
import { evaluateSession } from '../evaluate';
import { createTrialPlan, STANDARD_TIMELINE } from '../pvtSchedule';
import { generateScriptedRun } from '../scriptedRun';

const TODAY = 20_400;

describe('demo presets replay to their expected verdicts', () => {
  for (const preset of buildPresets(TODAY)) {
    it(`${preset.title} -> ${preset.expected}`, () => {
      const plan = createTrialPlan(preset.script.seed);
      const { run, samples } = generateScriptedRun(plan, preset.script);
      const evaluation = evaluateSession({
        mode: preset.mode,
        schedule: preset.schedule,
        now: preset.now,
        timeline: STANDARD_TIMELINE,
        run,
        samples,
        expectedFps: preset.script.ocular?.fps ?? 30,
        baselineMs: preset.baselineMs,
      });
      expect(evaluation.fusion.band).toBe(preset.expected);
      expect(evaluation.fusion.cameraTrusted).toBe(true);
      expect(evaluation.ocular!.liveness).toBe('passed');
    });
  }

  it('replays identically for the same seed', () => {
    const preset = buildPresets(TODAY)[2]!;
    const plan = createTrialPlan(preset.script.seed);
    const a = generateScriptedRun(plan, preset.script);
    const b = generateScriptedRun(plan, preset.script);
    expect(a.run).toEqual(b.run);
    expect(Array.from(a.samples!.ear.slice(0, a.samples!.length))).toEqual(
      Array.from(b.samples!.ear.slice(0, b.samples!.length)),
    );
  });

  it('loco pilot is driven RED by the microsleep override and shows a high-risk window', () => {
    const preset = buildPresets(TODAY).find((p) => p.id === 'loco-pilot')!;
    const plan = createTrialPlan(preset.script.seed);
    const { run, samples } = generateScriptedRun(plan, preset.script);
    const e = evaluateSession({
      mode: preset.mode,
      schedule: preset.schedule,
      now: preset.now,
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baselineMs: preset.baselineMs,
    });
    expect(e.fusion.overrides).toContain('microsleep');
    expect(e.riskWindow?.level).toBe('high');
  });

  it('rested athlete gets a peak window that starts at the test time', () => {
    const preset = buildPresets(TODAY)[0]!;
    const plan = createTrialPlan(preset.script.seed);
    const { run, samples } = generateScriptedRun(plan, preset.script);
    const e = evaluateSession({
      mode: preset.mode,
      schedule: preset.schedule,
      now: preset.now,
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baselineMs: preset.baselineMs,
    });
    expect(e.peakWindow!.start % 24).toBeCloseTo(16.5);
    expect(e.peakWindow!.end % 24).toBeCloseTo(19);
  });
});
