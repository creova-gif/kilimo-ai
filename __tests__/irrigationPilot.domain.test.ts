import {
  APPROVED_TEST_FIXTURE_ENVELOPE,
  BUNDLED_FIXTURE_ENVELOPE,
  PilotDomainError,
  buildPilotEvent,
  createDecisionRecord,
  evaluateObservation,
  isIrrigationPilotSegments,
  projectReceipt,
  validateObservation,
  verifyFixtureEnvelope,
} from '../lib/irrigation-pilot/domain';

const NOW = '2026-10-11T10:00:00.000Z';

const validObservation = {
  aggregateId: 'aggregate-1',
  observer: 'Demo operator',
  observedAt: NOW,
  soilCondition: 'dry' as const,
  rainfallMm: 0,
  leafCondition: 'mild_curl' as const,
  notes: 'Synthetic training observation',
};

describe('irrigation pilot fixture authenticity', () => {
  it('verifies the bundled exact bytes but keeps fresh evaluation blocked while approval is pending', () => {
    const result = verifyFixtureEnvelope(BUNDLED_FIXTURE_ENVELOPE);

    expect(result.signatureValid).toBe(true);
    expect(result.hashValid).toBe(true);
    expect(result.eligible).toBe(false);
    expect(result.reason).toBe('approval_pending');
    expect(result.fixture?.fixtureId).toBe('kilimo-irrigation-synthetic-v1');
  });

  it('accepts the signed unit-test-only approved fixture', () => {
    const result = verifyFixtureEnvelope(APPROVED_TEST_FIXTURE_ENVELOPE);

    expect(result).toMatchObject({ signatureValid: true, hashValid: true, eligible: true });
  });

  it('fails closed when one signed byte changes', () => {
    const altered = {
      ...APPROVED_TEST_FIXTURE_ENVELOPE,
      bytes: APPROVED_TEST_FIXTURE_ENVELOPE.bytes.replace('4.2', '4.3'),
    };

    const result = verifyFixtureEnvelope(altered);
    expect(result.eligible).toBe(false);
    expect(result.reason).toBe('signature_invalid');
  });
});

describe('manual observation and deterministic synthetic policy', () => {
  it('rejects missing and out-of-range observation fields', () => {
    expect(() => validateObservation({ ...validObservation, observer: '' })).toThrow(
      expect.objectContaining({ code: 'validation_failed' })
    );
    expect(() => validateObservation({ ...validObservation, rainfallMm: -1 })).toThrow(
      expect.objectContaining({ code: 'validation_failed' })
    );
  });

  it.each([
    [{ ...validObservation, rainfallMm: null }, 'ask_for_data'],
    [{ ...validObservation, leafCondition: 'severe_stress' as const }, 'escalate'],
    [{ ...validObservation, soilCondition: 'wet' as const }, 'abstain'],
    [validObservation, 'recommend'],
  ])('returns %s without generating field-specific quantities', (observation, disposition) => {
    const result = evaluateObservation(observation);
    expect(result.disposition).toBe(disposition);
    expect(JSON.stringify(result)).not.toMatch(/\b\d{3,}\s*(l|liters?|mm|am|pm)\b/i);
  });
});

describe('human decision records', () => {
  const recommendation = evaluateObservation(validObservation);

  it('creates a non-operational assignment only for accept or valid override', () => {
    const accepted = createDecisionRecord({
      aggregateId: 'aggregate-1',
      recommendation,
      branch: 'accept',
      actor: 'Demo owner',
      decidedAt: NOW,
    });
    expect(accepted.assignment?.label).toBe('NON-OPERATIONAL DEMO ASSIGNMENT');

    const rejected = createDecisionRecord({
      aggregateId: 'aggregate-1',
      recommendation,
      branch: 'reject',
      actor: 'Demo owner',
      reason: 'Owner declined the synthetic result',
      decidedAt: NOW,
    });
    expect(rejected.assignment).toBeNull();
  });

  it('requires reasons and an allowed code for owner override', () => {
    expect(() =>
      createDecisionRecord({
        aggregateId: 'aggregate-1',
        recommendation,
        branch: 'override',
        actor: 'Demo owner',
        decidedAt: NOW,
        overrideCode: 'demo_hold_and_recheck',
      })
    ).toThrow(expect.objectContaining({ code: 'validation_failed' }));
  });
});

describe('append-only event receipts', () => {
  it('projects a complete branch receipt from valid ordered events', () => {
    const observation = buildPilotEvent({
      id: 'event-1',
      aggregateId: 'aggregate-1',
      sequence: 1,
      idempotencyKey: 'observation-1',
      type: 'observation_recorded',
      priorState: 'observe',
      nextState: 'decide',
      payload: validObservation,
      fixtureHash: APPROVED_TEST_FIXTURE_ENVELOPE.expectedSha256Hex,
      occurredAt: NOW,
      language: 'en',
    });
    const decision = buildPilotEvent({
      id: 'event-2',
      aggregateId: 'aggregate-1',
      sequence: 2,
      idempotencyKey: 'decision-1',
      type: 'decision_recorded',
      priorState: 'decide',
      nextState: 'receipt',
      payload: { branch: 'reject', reason: 'Synthetic owner choice', assignment: null },
      fixtureHash: APPROVED_TEST_FIXTURE_ENVELOPE.expectedSha256Hex,
      occurredAt: NOW,
      language: 'sw',
    });

    expect(projectReceipt([observation, decision])).toMatchObject({
      aggregateId: 'aggregate-1',
      branch: 'reject',
      assignmentCreated: false,
      language: 'sw',
    });
  });

  it.each([
    ['sequence gap', (events: any[]) => [{ ...events[0], sequence: 2 }, events[1]]],
    [
      'checksum mismatch',
      (events: any[]) => [{ ...events[0], rowChecksum: 'tampered' }, events[1]],
    ],
  ])('fails closed on %s', (_label, mutate) => {
    const event = buildPilotEvent({
      id: 'event-1',
      aggregateId: 'aggregate-1',
      sequence: 1,
      idempotencyKey: 'event-1',
      type: 'observation_recorded',
      priorState: 'observe',
      nextState: 'decide',
      payload: validObservation,
      fixtureHash: 'fixture-hash',
      occurredAt: NOW,
      language: 'en',
    });
    const decision = buildPilotEvent({
      id: 'event-2',
      aggregateId: 'aggregate-1',
      sequence: 2,
      idempotencyKey: 'event-2',
      type: 'decision_recorded',
      priorState: 'decide',
      nextState: 'receipt',
      payload: { branch: 'accept', assignment: { id: 'assignment-1' } },
      fixtureHash: 'fixture-hash',
      occurredAt: NOW,
      language: 'en',
    });

    expect(() => projectReceipt(mutate([event, decision]))).toThrow(
      expect.objectContaining({ code: 'receipt_incomplete' })
    );
  });

  it('rejects reversed transitions and branch-assignment contradictions', () => {
    const observation = buildPilotEvent({
      id: 'event-1',
      aggregateId: 'aggregate-1',
      sequence: 1,
      idempotencyKey: 'event-1',
      type: 'observation_recorded',
      priorState: 'observe',
      nextState: 'decide',
      payload: validObservation,
      fixtureHash: 'fixture-hash',
      occurredAt: NOW,
      language: 'en',
    });
    const contradictoryDecision = buildPilotEvent({
      id: 'event-2',
      aggregateId: 'aggregate-1',
      sequence: 2,
      idempotencyKey: 'event-2',
      type: 'decision_recorded',
      priorState: 'decide',
      nextState: 'receipt',
      payload: { branch: 'reject', assignment: { id: 'must-not-exist' } },
      fixtureHash: 'fixture-hash',
      occurredAt: NOW,
      language: 'en',
    });

    expect(() => projectReceipt([observation, contradictoryDecision])).toThrow(
      expect.objectContaining({ code: 'receipt_incomplete' })
    );
    expect(() =>
      projectReceipt([
        { ...observation, type: 'decision_recorded' },
        { ...contradictoryDecision, type: 'observation_recorded' },
      ])
    ).toThrow(expect.objectContaining({ code: 'receipt_incomplete' }));
  });

  it('keeps the route predicate exact', () => {
    expect(isIrrigationPilotSegments(['irrigation-pilot'])).toBe(true);
    expect(isIrrigationPilotSegments(['(tabs)'])).toBe(false);
    expect(isIrrigationPilotSegments(['irrigation-pilot', 'nested'])).toBe(false);
  });

  it('exposes typed domain error codes', () => {
    const error = new PilotDomainError('duplicate_transition', 'Duplicate');
    expect(error.code).toBe('duplicate_transition');
  });
});
