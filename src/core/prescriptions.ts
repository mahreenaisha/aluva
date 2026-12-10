import type { Band, Mode } from './types';

export interface Prescription {
  verdict: string;
  headline: string;
  actions: string[];
}

const ATHLETE: Record<Band, Prescription> = {
  GREEN: {
    verdict: 'Push heavy',
    headline: 'Your nervous system is fresh. Cleared for heavy lifts, sprints and PR attempts.',
    actions: [
      'Schedule your hardest set inside the peak window.',
      'Full warm-up, then work up to top singles or race pace.',
    ],
  },
  AMBER: {
    verdict: 'Technique only',
    headline: 'Moderate fatigue or masked sleep debt. Keep today sub-maximal.',
    actions: [
      'Cap effort at RPE 7. Focus on technique, mobility and volume at 60-70%.',
      'Skip max-effort attempts and plyometrics.',
      'Retest tomorrow morning after a full night of sleep.',
    ],
  },
  RED: {
    verdict: 'Deload',
    headline: 'High CNS fatigue. Training hard today raises injury and overtraining risk.',
    actions: [
      'Active recovery only: easy walk, mobility, zone-1 cardio under 30 minutes.',
      'Prioritise 8+ hours of sleep tonight, aligned to night-time.',
      'Run the 3-minute deep retest before your next hard session.',
    ],
  },
};

const DUTY: Record<Band, Prescription> = {
  GREEN: {
    verdict: 'Fit for duty',
    headline: 'Alertness is within your normal range for this time of day.',
    actions: [
      'Proceed with sign-on.',
      'Use standard vigilance practices during the predicted risk window.',
    ],
  },
  AMBER: {
    verdict: 'Caution',
    headline: 'Fatigue or sleep debt detected. Fit only with countermeasures.',
    actions: [
      'Assign a co-pilot cross-check for signals and speed restrictions.',
      'Take a 20-minute controlled nap or caffeine before the risk window.',
      'Run the 3-minute deep retest before sign-on.',
    ],
  },
  RED: {
    verdict: 'Unfit for duty',
    headline: 'High microsleep risk. Not safe for safety-critical work right now.',
    actions: [
      'Mandatory rest before any safety-critical duty.',
      'Report to the crew controller for a relief arrangement.',
      'Retest only after at least 7 hours of rest.',
    ],
  },
};

export function prescriptionFor(mode: Mode, band: Band): Prescription {
  return (mode === 'athlete' ? ATHLETE : DUTY)[band];
}

export function verdictLabel(mode: Mode, band: Band): string {
  if (mode === 'duty') return band === 'GREEN' ? 'FIT' : band === 'AMBER' ? 'CAUTION' : 'UNFIT';
  return band === 'GREEN' ? 'GREEN' : band === 'AMBER' ? 'AMBER' : 'RED';
}
