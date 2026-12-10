import { describe, expect, it } from 'vitest';

import { splitGlossary } from '../glossary';

describe('splitGlossary', () => {
  it('keeps the original spelling of a term and the words around it', () => {
    expect(splitGlossary('Eyes closed 12% of the time (PERCLOS). Hard override to Red.')).toEqual([
      { text: 'Eyes closed 12% of the time (' },
      { text: 'PERCLOS', id: 'perclos' },
      { text: '). Hard override to Red.' },
    ]);
  });

  it('links the longer lapse phrase once', () => {
    expect(splitGlossary('3 attention lapses. Other checks did not agree.')).toEqual([
      { text: '3 ' },
      { text: 'attention lapses', id: 'lapse' },
      { text: '. Other checks did not agree.' },
    ]);
  });

  it('leaves a sentence with no jargon as one piece', () => {
    expect(splitGlossary('Not enough camera evidence for Fit.')).toEqual([
      { text: 'Not enough camera evidence for Fit.' },
    ]);
  });
});
