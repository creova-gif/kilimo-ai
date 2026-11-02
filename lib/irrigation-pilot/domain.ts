import * as ed25519 from '@noble/ed25519';
import { sha256, sha512 } from '@noble/hashes/sha2.js';

ed25519.utils.sha512Sync = (...messages) => sha512(ed25519.utils.concatBytes(...messages));

export type PilotLanguage = 'en' | 'sw';
export type PilotStage = 'observe' | 'decide' | 'receipt';
export type SoilCondition = 'dry' | 'moist' | 'wet';
export type LeafCondition = 'normal' | 'mild_curl' | 'severe_stress';
export type PolicyDisposition = 'ask_for_data' | 'escalate' | 'abstain' | 'recommend';
export type DecisionBranch = 'accept' | 'reject' | 'override';

export type FixtureEnvelope = {
  bytes: string;
  publicKeyHex: string;
  signatureHex: string;
  expectedSha256Hex: string;
};

export type PilotFixture = {
  schemaVersion: number;
  fixtureId: string;
  fixtureVersion: string;
  policyId: string;
  policyVersion: string;
  policyClass: 'synthetic_test_only';
  approval: {
    status: 'pending' | 'approved' | 'rejected';
    reviewerId: string | null;
    signedAt: string | null;
    scope: 'test-only';
  };
  labels: [string, string];
  field: {
    id: string;
    name: string;
    crop: string;
    areaAcres: number;
    irrigationMethod: string;
  };
};

export type FixtureVerification = {
  signatureValid: boolean;
  hashValid: boolean;
  eligible: boolean;
  reason:
    | 'verified'
    | 'signature_invalid'
    | 'hash_invalid'
    | 'approval_pending'
    | 'approval_invalid';
  fixture?: PilotFixture;
};

export type PilotObservation = {
  aggregateId: string;
  observer: string;
  observedAt: string;
  soilCondition: SoilCondition;
  rainfallMm: number | null;
  leafCondition: LeafCondition;
  notes?: string;
};

export type PolicyResult = {
  policyId: 'synthetic-manual-irrigation-demo';
  disposition: PolicyDisposition;
  actionCode:
    | 'demo_collect_rainfall'
    | 'demo_request_human_review'
    | 'demo_hold_and_recheck'
    | 'demo_review_irrigation';
  explanation: string;
  operational: false;
};

export type DemoAssignment = {
  id: string;
  label: 'NON-OPERATIONAL DEMO ASSIGNMENT';
  actionCode: PolicyResult['actionCode'];
  operational: false;
};

export type DecisionRecord = {
  aggregateId: string;
  recommendation: PolicyResult;
  branch: DecisionBranch;
  actor: string;
  reason: string | null;
  decidedAt: string;
  overrideCode: PolicyResult['actionCode'] | null;
  assignment: DemoAssignment | null;
};

export type PilotEvent = {
  id: string;
  aggregateId: string;
  sequence: number;
  idempotencyKey: string;
  type: 'observation_recorded' | 'decision_recorded';
  priorState: PilotStage;
  nextState: PilotStage;
  payload: unknown;
  fixtureHash: string;
  actorClass: string;
  deviceBuildId: string;
  occurredAt: string;
  language: PilotLanguage;
  rowChecksum: string;
};

export type ReceiptProjection = {
  aggregateId: string;
  branch: DecisionBranch;
  assignmentCreated: boolean;
  language: PilotLanguage;
  eventCount: number;
  fixtureHash: string;
};

export type PilotDomainErrorCode =
  | 'validation_failed'
  | 'duplicate_transition'
  | 'receipt_incomplete';

export class PilotDomainError extends Error {
  constructor(
    public readonly code: PilotDomainErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'PilotDomainError';
  }
}

const BUNDLED_FIXTURE_BYTES =
  '{"schemaVersion":1,"fixtureId":"kilimo-irrigation-synthetic-v1","fixtureVersion":"1.0.0","policyId":"synthetic-manual-irrigation-demo","policyVersion":"1.0.0","policyClass":"synthetic_test_only","approval":{"status":"pending","reviewerId":null,"signedAt":null,"scope":"test-only"},"labels":["SYNTHETIC DEMO / ONYESHO LA MAJARIBIO","NOT FIELD-SPECIFIC GUIDANCE"],"field":{"id":"synthetic-arusha-tomato-a","name":"Arusha Tomato Training Plot","crop":"tomato","areaAcres":4.2,"irrigationMethod":"pump"}}';

const APPROVED_TEST_FIXTURE_BYTES =
  '{"schemaVersion":1,"fixtureId":"unit-test-irrigation-synthetic-v1","fixtureVersion":"1.0.0","policyId":"synthetic-manual-irrigation-demo","policyVersion":"1.0.0","policyClass":"synthetic_test_only","approval":{"status":"approved","reviewerId":"unit-test-product-truth-reviewer","signedAt":"2026-10-11T00:00:00.000Z","scope":"test-only"},"labels":["SYNTHETIC DEMO / ONYESHO LA MAJARIBIO","NOT FIELD-SPECIFIC GUIDANCE"],"field":{"id":"synthetic-arusha-tomato-a","name":"Arusha Tomato Training Plot","crop":"tomato","areaAcres":4.2,"irrigationMethod":"pump"}}';

export const BUNDLED_FIXTURE_ENVELOPE: FixtureEnvelope = Object.freeze({
  bytes: BUNDLED_FIXTURE_BYTES,
  publicKeyHex: '285c14bc638646e08182ab04856e9a30deb18fee70acf31468236f2dba296e7f',
  signatureHex:
    '9a6e3b35c1ae3835fe782137023e7dac6c7cdf32caaa854b0bea733b30904204470c6f5851f436441ab45c31e348f669e7dfa64b1f513051279f78bd0fa66005',
  expectedSha256Hex: '0b6d29f6e5f170ec79a8f37072173baafc17733345e36ce0c17e572b439e2d6e',
});

// This key signs only the deliberately approved unit-test fixture. It is never used by the app route.
export const APPROVED_TEST_FIXTURE_ENVELOPE: FixtureEnvelope = Object.freeze({
  bytes: APPROVED_TEST_FIXTURE_BYTES,
  publicKeyHex: 'ad25a0b8074b6e290280cadba459983147d5783c102a172e4c8713f360cac0c0',
  signatureHex:
    '187c36bcab649ece369c6ebc6fb9dd370a1e042f62add7c61ceb8edd798e033c5ef6b6c62cf0059a926f9ffb4cc0544bc951ac2a281ecc6c2ea62c0625f7170c',
  expectedSha256Hex: '9a504207a83ad0a18b39e9dff26c4fda9efebd57c3e52c63413a3e5e9d0884a1',
});

function utf8Bytes(value: string): Uint8Array {
  const result: number[] = [];
  for (const character of value) {
    const point = character.codePointAt(0)!;
    if (point <= 0x7f) result.push(point);
    else if (point <= 0x7ff) result.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f));
    else if (point <= 0xffff) {
      result.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f));
    } else {
      result.push(
        0xf0 | (point >> 18),
        0x80 | ((point >> 12) & 0x3f),
        0x80 | ((point >> 6) & 0x3f),
        0x80 | (point & 0x3f)
      );
    }
  }
  return Uint8Array.from(result);
}

function hexToBytes(value: string): Uint8Array {
  if (value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) throw new Error('Invalid hex');
  return Uint8Array.from(value.match(/.{2}/g)!.map((byte) => Number.parseInt(byte, 16)));
}

function bytesToHex(value: Uint8Array): string {
  return Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  return `{${Object.keys(value as Record<string, unknown>)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalize((value as Record<string, unknown>)[key])}`)
    .join(',')}}`;
}

function sha256Hex(value: string): string {
  return bytesToHex(sha256(utf8Bytes(value)));
}

export function verifyFixtureEnvelope(envelope: FixtureEnvelope): FixtureVerification {
  const bytes = utf8Bytes(envelope.bytes);
  const signatureValid = (() => {
    try {
      return ed25519.sync.verify(
        hexToBytes(envelope.signatureHex),
        bytes,
        hexToBytes(envelope.publicKeyHex)
      );
    } catch {
      return false;
    }
  })();

  const hashValid = sha256Hex(envelope.bytes) === envelope.expectedSha256Hex.toLowerCase();
  if (!signatureValid)
    return { signatureValid, hashValid, eligible: false, reason: 'signature_invalid' };
  if (!hashValid) return { signatureValid, hashValid, eligible: false, reason: 'hash_invalid' };

  let fixture: PilotFixture;
  try {
    fixture = JSON.parse(envelope.bytes) as PilotFixture;
  } catch {
    return { signatureValid, hashValid, eligible: false, reason: 'approval_invalid' };
  }

  if (fixture.approval?.status === 'pending') {
    return { signatureValid, hashValid, eligible: false, reason: 'approval_pending', fixture };
  }
  if (
    fixture.approval?.status !== 'approved' ||
    !fixture.approval.reviewerId ||
    !fixture.approval.signedAt ||
    fixture.approval.scope !== 'test-only'
  ) {
    return { signatureValid, hashValid, eligible: false, reason: 'approval_invalid', fixture };
  }
  return { signatureValid, hashValid, eligible: true, reason: 'verified', fixture };
}

export function validateObservation(observation: PilotObservation): PilotObservation {
  const validSoil = ['dry', 'moist', 'wet'].includes(observation.soilCondition);
  const validLeaf = ['normal', 'mild_curl', 'severe_stress'].includes(observation.leafCondition);
  const validRainfall =
    observation.rainfallMm === null ||
    (Number.isFinite(observation.rainfallMm) &&
      observation.rainfallMm >= 0 &&
      observation.rainfallMm <= 500);

  if (
    !observation.aggregateId?.trim() ||
    !observation.observer?.trim() ||
    !observation.observedAt ||
    !validSoil ||
    !validLeaf ||
    !validRainfall
  ) {
    throw new PilotDomainError(
      'validation_failed',
      'Complete the synthetic observation with valid values.'
    );
  }
  return {
    ...observation,
    observer: observation.observer.trim(),
    notes: observation.notes?.trim(),
  };
}

export function evaluateObservation(input: PilotObservation): PolicyResult {
  const observation = validateObservation(input);
  if (observation.rainfallMm === null) {
    return {
      policyId: 'synthetic-manual-irrigation-demo',
      disposition: 'ask_for_data',
      actionCode: 'demo_collect_rainfall',
      explanation: 'Record the missing synthetic rainfall observation before continuing.',
      operational: false,
    };
  }
  if (observation.leafCondition === 'severe_stress') {
    return {
      policyId: 'synthetic-manual-irrigation-demo',
      disposition: 'escalate',
      actionCode: 'demo_request_human_review',
      explanation: 'The synthetic stress flag requires a human review.',
      operational: false,
    };
  }
  if (observation.soilCondition === 'wet') {
    return {
      policyId: 'synthetic-manual-irrigation-demo',
      disposition: 'abstain',
      actionCode: 'demo_hold_and_recheck',
      explanation: 'The synthetic policy abstains and asks the owner to reassess.',
      operational: false,
    };
  }
  return {
    policyId: 'synthetic-manual-irrigation-demo',
    disposition: 'recommend',
    actionCode: 'demo_review_irrigation',
    explanation: 'Review the synthetic irrigation decision with the demo owner.',
    operational: false,
  };
}

export function createDecisionRecord(input: {
  aggregateId: string;
  recommendation: PolicyResult;
  branch: DecisionBranch;
  actor: string;
  reason?: string;
  decidedAt: string;
  overrideCode?: PolicyResult['actionCode'];
}): DecisionRecord {
  const reason = input.reason?.trim() || null;
  const allowedOverrideCodes: PolicyResult['actionCode'][] = [
    'demo_collect_rainfall',
    'demo_request_human_review',
    'demo_hold_and_recheck',
    'demo_review_irrigation',
  ];
  if (!input.aggregateId?.trim() || !input.actor?.trim() || !input.decidedAt) {
    throw new PilotDomainError('validation_failed', 'Decision actor and timestamp are required.');
  }
  if (input.branch === 'reject' && !reason) {
    throw new PilotDomainError('validation_failed', 'A rejection reason is required.');
  }
  if (
    input.branch === 'override' &&
    (!reason || !input.overrideCode || !allowedOverrideCodes.includes(input.overrideCode))
  ) {
    throw new PilotDomainError('validation_failed', 'An allowed override and reason are required.');
  }

  const actionCode =
    input.branch === 'override' ? input.overrideCode! : input.recommendation.actionCode;
  const assignment =
    input.branch === 'reject'
      ? null
      : {
          id: `${input.aggregateId}-${input.decidedAt}`,
          label: 'NON-OPERATIONAL DEMO ASSIGNMENT' as const,
          actionCode,
          operational: false as const,
        };

  return {
    aggregateId: input.aggregateId,
    recommendation: input.recommendation,
    branch: input.branch,
    actor: input.actor.trim(),
    reason,
    decidedAt: input.decidedAt,
    overrideCode: input.branch === 'override' ? input.overrideCode! : null,
    assignment,
  };
}

type PilotEventInput = Omit<PilotEvent, 'rowChecksum' | 'actorClass' | 'deviceBuildId'> & {
  actorClass?: string;
  deviceBuildId?: string;
};

function eventChecksum(event: Omit<PilotEvent, 'rowChecksum'>): string {
  return sha256Hex(canonicalize(event));
}

export function buildPilotEvent(input: PilotEventInput): PilotEvent {
  if (!input.id || !input.aggregateId || !input.idempotencyKey || input.sequence < 1) {
    throw new PilotDomainError('validation_failed', 'Event identity and sequence are required.');
  }
  const unsigned: Omit<PilotEvent, 'rowChecksum'> = {
    id: input.id,
    aggregateId: input.aggregateId,
    sequence: input.sequence,
    idempotencyKey: input.idempotencyKey,
    type: input.type,
    priorState: input.priorState,
    nextState: input.nextState,
    payload: input.payload,
    fixtureHash: input.fixtureHash,
    actorClass: input.actorClass ?? 'demo_operator',
    deviceBuildId: input.deviceBuildId ?? 'local-preview',
    occurredAt: input.occurredAt,
    language: input.language,
  };
  return { ...unsigned, rowChecksum: eventChecksum(unsigned) };
}

export function projectReceipt(events: PilotEvent[]): ReceiptProjection {
  if (events.length !== 2) {
    throw new PilotDomainError(
      'receipt_incomplete',
      'A receipt needs exactly one observation and one decision.'
    );
  }
  const ordered = [...events].sort((left, right) => left.sequence - right.sequence);
  const aggregateId = ordered[0].aggregateId;
  const fixtureHash = ordered[0].fixtureHash;

  ordered.forEach((event, index) => {
    const { rowChecksum, ...unsigned } = event;
    if (
      event.aggregateId !== aggregateId ||
      event.fixtureHash !== fixtureHash ||
      event.sequence !== index + 1 ||
      eventChecksum(unsigned) !== rowChecksum
    ) {
      throw new PilotDomainError('receipt_incomplete', 'The event trail is incomplete or altered.');
    }
  });

  const [observation, decision] = ordered;
  if (
    observation.type !== 'observation_recorded' ||
    observation.priorState !== 'observe' ||
    observation.nextState !== 'decide' ||
    decision.type !== 'decision_recorded' ||
    decision.priorState !== 'decide' ||
    decision.nextState !== 'receipt'
  ) {
    throw new PilotDomainError('receipt_incomplete', 'The required event transitions are invalid.');
  }
  const payload = decision.payload as { branch?: DecisionBranch; assignment?: unknown };
  if (!payload.branch || !['accept', 'reject', 'override'].includes(payload.branch)) {
    throw new PilotDomainError('receipt_incomplete', 'The decision branch is invalid.');
  }
  if (
    (payload.branch === 'reject' && payload.assignment) ||
    (payload.branch !== 'reject' && !payload.assignment)
  ) {
    throw new PilotDomainError(
      'receipt_incomplete',
      'The assignment does not match the recorded decision branch.'
    );
  }

  return {
    aggregateId,
    branch: payload.branch,
    assignmentCreated: Boolean(payload.assignment),
    language: decision.language,
    eventCount: ordered.length,
    fixtureHash,
  };
}

export function isIrrigationPilotSegments(segments: readonly string[]): boolean {
  return segments.length === 1 && segments[0] === 'irrigation-pilot';
}
