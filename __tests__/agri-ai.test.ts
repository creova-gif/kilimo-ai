import { parseAgriAdvice, formatAgriReply } from '../lib/agri-ai';

describe('parseAgriAdvice', () => {
  it('parses a well-formed rag-chat response', () => {
    const advice = parseAgriAdvice({
      response: 'Scout weekly for fall armyworm.',
      sources: [{ title: 'Maize — fall armyworm', category: 'crop_disease' }],
      hasKnowledge: true,
      requiresProfessionalConfirmation: false,
    });
    expect(advice.answer).toBe('Scout weekly for fall armyworm.');
    expect(advice.sources).toEqual([{ title: 'Maize — fall armyworm', category: 'crop_disease' }]);
    expect(advice.hasKnowledge).toBe(true);
    expect(advice.requiresProfessionalConfirmation).toBe(false);
  });

  it('never throws on malformed/missing fields — degrades to safe empty values', () => {
    expect(() => parseAgriAdvice({})).not.toThrow();
    expect(() => parseAgriAdvice(null)).not.toThrow();
    expect(() => parseAgriAdvice(undefined)).not.toThrow();

    const advice = parseAgriAdvice({ response: 42, sources: 'not an array' });
    expect(advice.answer).toBe('');
    expect(advice.sources).toEqual([]);
    expect(advice.hasKnowledge).toBe(false);
    expect(advice.requiresProfessionalConfirmation).toBe(false);
  });

  it('filters out malformed source entries rather than crashing', () => {
    const advice = parseAgriAdvice({
      response: 'ok',
      sources: [{ title: 'Real', category: 'pests' }, { nope: true }, null, 'string'],
    });
    expect(advice.sources).toEqual([{ title: 'Real', category: 'pests' }]);
  });
});

describe('formatAgriReply', () => {
  it('returns just the answer when there is nothing else to add', () => {
    const reply = formatAgriReply(
      {
        answer: 'Water deeply once a week.',
        sources: [],
        hasKnowledge: true,
        requiresProfessionalConfirmation: false,
      },
      'en'
    );
    expect(reply).toBe('Water deeply once a week.');
  });

  it('appends a sources line when retrieval found knowledge', () => {
    const reply = formatAgriReply(
      {
        answer: 'Scout for borers.',
        sources: [
          { title: 'Maize — fall armyworm', category: 'crop_disease' },
          { title: 'Maize — planting window', category: 'planting_calendar' },
        ],
        hasKnowledge: true,
        requiresProfessionalConfirmation: false,
      },
      'en'
    );
    expect(reply).toContain('Sources: Maize — fall armyworm, Maize — planting window');
  });

  it('warns honestly when no local knowledge matched', () => {
    const reply = formatAgriReply(
      {
        answer: 'General answer.',
        sources: [],
        hasKnowledge: false,
        requiresProfessionalConfirmation: false,
      },
      'en'
    );
    expect(reply).toContain('no local verified knowledge matched');
  });

  it('adds a professional-confirmation warning for chemical questions', () => {
    const reply = formatAgriReply(
      {
        answer: 'Apply sparingly.',
        sources: [],
        hasKnowledge: true,
        requiresProfessionalConfirmation: true,
      },
      'sw'
    );
    expect(reply).toContain('afisa ugani');
  });
});
