export const GLOSSARY = {
  perclos: {
    title: 'PERCLOS',
    body: 'How much of the check your eyes were closed. A little is normal blinking. A high number means your eyelids were down for a long time.',
  },
  microsleep: {
    title: 'Microsleep',
    body: 'Your eyes stayed closed for half a second or longer. That is a tiny moment of falling asleep.',
  },
  nod: {
    title: 'Head nod',
    body: 'Your head dropped and came back up, the way it does when you are fighting sleep.',
  },
  lapse: {
    title: 'Lapse',
    body: 'A tap that was much slower than usual, or a dot you missed. It is counted on its own, not folded into your average speed.',
  },
  earlyTap: {
    title: 'Early tap',
    body: 'You tapped before the dot appeared, or so fast it could not be a real reaction.',
  },
  sleepPressure: {
    title: 'Sleep pressure',
    body: 'How drained you are from being awake. It builds through the day and fills back up when you sleep.',
  },
  bodyClock: {
    title: 'Body clock',
    body: 'Your built-in time of day. Most people are dullest around 4 am and sharper in the late afternoon.',
  },
  sleepDebt: {
    title: 'Sleep debt',
    body: 'The cost of several short nights. One afternoon does not clear it.',
  },
  baseline: {
    title: 'Baseline',
    body: 'Your usual tap speed on this phone, taken from your quicker recent checks.',
  },
  slowing: {
    title: 'Slowing',
    body: 'How much slower this check was than your usual speed. A small gap is ignored.',
  },
  lapseThreshold: {
    title: 'Lapse threshold',
    body: 'How slow a tap has to be before it counts as a lapse.',
  },
  goNoGo: {
    title: 'Go / No-Go',
    body: 'Filled dots you should tap, and hollow rings you should skip. Tapping a ring is an impulse. Missing a filled dot is a miss.',
  },
  validTrials: {
    title: 'Valid trials',
    body: 'Dots you tapped as a real reaction: not too early, and not a miss.',
  },
  reactionTime: {
    title: 'Reaction time',
    body: 'How long you took to tap after the dot appeared. Median is the middle tap. Mean is the average.',
  },
  cameraFrames: {
    title: 'Camera frames',
    body: 'How many pictures of your face the check could actually use.',
  },
  blinks: {
    title: 'Blinks',
    body: 'A slow blink lasts 300 ms or longer. Several slow blinks are a sign of tired eyes.',
  },
  gaze: {
    title: 'Gaze shift',
    body: 'How long your eyes took to follow a target that jumped to a corner. This is extra information. It is not part of the score.',
  },
  liveness: {
    title: 'Liveness',
    body: 'Whether your eyes actually moved with the targets. That is how the check knows it is you, not a photo.',
  },
  identity: {
    title: 'Identity',
    body: 'Whether this face matches the one saved on this phone.',
  },
} as const;

export type TermId = keyof typeof GLOSSARY;

const MATCHERS: { id: TermId; re: RegExp }[] = [
  { id: 'perclos', re: /\bPERCLOS\b/gi },
  { id: 'microsleep', re: /\bmicrosleeps?\b/gi },
  { id: 'lapse', re: /\battention lapses\b|\blapses\b/gi },
  { id: 'liveness', re: /\bliveness\b/gi },
];

/** Split a sentence so known jargon can be tapped. The matched spelling is kept. */
export function splitGlossary(text: string): { text: string; id?: TermId }[] {
  const hits: { start: number; end: number; id: TermId }[] = [];
  for (const { id, re } of MATCHERS) {
    for (const match of text.matchAll(re)) {
      if (match.index == null) continue;
      hits.push({ start: match.index, end: match.index + match[0].length, id });
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const taken: typeof hits = [];
  for (const hit of hits) {
    if (taken.some((t) => hit.start < t.end && hit.end > t.start)) continue;
    taken.push(hit);
  }
  taken.sort((a, b) => a.start - b.start);
  const out: { text: string; id?: TermId }[] = [];
  let cursor = 0;
  for (const hit of taken) {
    if (hit.start > cursor) out.push({ text: text.slice(cursor, hit.start) });
    out.push({ text: text.slice(hit.start, hit.end), id: hit.id });
    cursor = hit.end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor) });
  if (out.length === 0) out.push({ text });
  return out;
}
