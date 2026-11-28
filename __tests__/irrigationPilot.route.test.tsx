import React from 'react';
import { AccessibilityInfo, ScrollView } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import IrrigationPilotRoute, {
  IrrigationPilotScreen,
  type PilotStoragePort,
} from '../app/irrigation-pilot';
import {
  APPROVED_TEST_FIXTURE_ENVELOPE,
  BUNDLED_FIXTURE_ENVELOPE,
  buildPilotEvent,
  createDecisionRecord,
  evaluateObservation,
  type PilotEvent,
} from '../lib/irrigation-pilot/domain';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn() }),
}));

function makeStorage(
  options: {
    failNext?: boolean;
    failList?: boolean;
    failInitialize?: boolean;
    initialEvents?: PilotEvent[];
  } = {}
): PilotStoragePort {
  const events: PilotEvent[] = [...(options.initialEvents ?? [])];
  let failNext = Boolean(options.failNext);
  return {
    initialize: jest.fn(async () => {
      if (options.failInitialize) throw new Error('migration unavailable');
      return [...events];
    }),
    append: jest.fn(async (event) => {
      if (failNext) {
        failNext = false;
        throw new Error('disk full');
      }
      events.push(event);
      return event;
    }),
    list: jest.fn(async () => {
      if (options.failList) throw new Error('readback unavailable');
      return [...events];
    }),
  };
}

async function completeObservation(view: ReturnType<typeof render>) {
  await view.findByText('Stage 1 of 3 · OBSERVE');
  fireEvent.press(view.getByLabelText('Dry soil'));
  fireEvent.changeText(view.getByLabelText('Rainfall since last decision in millimeters'), '0');
  fireEvent.press(view.getByLabelText('Mild midday leaf curl'));
  fireEvent.press(view.getByText('Save observation'));
  await view.findByText('Stage 2 of 3 · DECIDE');
}

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('irrigation pilot route', () => {
  it('fails closed by default and offers replay only after an explicit choice', async () => {
    const view = render(<IrrigationPilotRoute />);

    expect(
      await view.findByText('FIXTURE NOT VERIFIED / KIELELEZO HAKIJATHIBITISHWA')
    ).toBeTruthy();
    expect(view.queryByText('Save observation')).toBeNull();

    fireEvent.press(view.getByText('Open pre-recorded replay / Fungua rekodi ya mfano'));
    expect(view.getByText('PRE-RECORDED REPLAY')).toBeTruthy();
    expect(view.getByText('NOT A FRESH EVALUATION')).toBeTruthy();

    fireEvent.press(view.getByText('Kiswahili'));
    expect(view.getByText('REKODI YA MFANO ILIYOREKODIWA MAPEMA')).toBeTruthy();
    expect(view.getByText('SI TATHMINI MPYA')).toBeTruthy();
  });

  it('moves Observe to Decide only after durable save and creates an accept receipt', async () => {
    const storage = makeStorage();
    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={storage}
        now={() => '2026-10-11T10:00:00.000Z'}
        idFactory={(() => {
          let id = 0;
          return () => `id-${++id}`;
        })()}
      />
    );

    expect(await view.findByText('Stage 1 of 3 · OBSERVE')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Dry soil'));
    fireEvent.changeText(view.getByLabelText('Rainfall since last decision in millimeters'), '0');
    fireEvent.press(view.getByLabelText('Mild midday leaf curl'));
    fireEvent.press(view.getByText('Save observation'));

    expect(await view.findByText('Stage 2 of 3 · DECIDE')).toBeTruthy();
    fireEvent.press(view.getByText('Accept synthetic result'));
    expect(view.getByText('Accept this immutable synthetic result?')).toBeTruthy();
    fireEvent.press(view.getByText('Confirm accept'));

    expect(await view.findByText('Stage 3 of 3 · RECEIPT')).toBeTruthy();
    expect(view.getByText('NON-OPERATIONAL DEMO ASSIGNMENT')).toBeTruthy();
    expect(view.getByText('View event trail / Angalia mfuatano wa matukio')).toBeTruthy();
    expect(storage.append).toHaveBeenCalledTimes(2);
  });

  it('requires deliberate reasons for override and reject branches', async () => {
    const overrideView = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage()}
      />
    );
    await completeObservation(overrideView);
    fireEvent.press(overrideView.getByText('Override with owner reason'));
    expect(overrideView.getByText('Record an owner override?')).toBeTruthy();
    fireEvent.changeText(
      overrideView.getByLabelText('Owner decision reason'),
      'Owner wants a cautious recheck'
    );
    fireEvent.press(overrideView.getByText('Confirm owner override'));
    expect(await overrideView.findByText('Branch: OVERRIDE')).toBeTruthy();

    overrideView.unmount();
    const rejectView = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage()}
      />
    );
    await completeObservation(rejectView);
    fireEvent.press(rejectView.getByText('Reject and close'));
    expect(rejectView.queryByText('Stage 3 of 3 · RECEIPT')).toBeNull();
    expect(rejectView.getByText('Reject this synthetic result?')).toBeTruthy();
    fireEvent.changeText(rejectView.getByLabelText('Owner decision reason'), 'Owner declined');
    fireEvent.press(rejectView.getByText('Confirm reject'));
    expect(await rejectView.findByText('NO ASSIGNMENT CREATED')).toBeTruthy();
  });

  it('shows RECEIPT INCOMPLETE after a durable decision when trail reconstruction fails', async () => {
    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage({ failList: true })}
      />
    );
    await completeObservation(view);
    fireEvent.press(view.getByText('Accept synthetic result'));
    fireEvent.press(view.getByText('Confirm accept'));

    expect(await view.findByText('RECEIPT INCOMPLETE / RISITI HAIJAKAMILIKA')).toBeTruthy();
    expect(view.queryByText('SAVED · CHECKSUM VERIFIED')).toBeNull();
  });

  it('localizes receipt recovery without translating the critical bilingual state label', async () => {
    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage({ failList: true })}
      />
    );
    await view.findByText('Stage 1 of 3 · OBSERVE');
    fireEvent.press(view.getByText('Kiswahili'));
    fireEvent.press(view.getByLabelText('Udongo mkavu'));
    fireEvent.changeText(view.getByLabelText('Mvua tangu uamuzi uliopita kwa milimita'), '0');
    fireEvent.press(view.getByLabelText('Majani yamejikunja kidogo mchana'));
    fireEvent.press(view.getByText('Hifadhi uchunguzi'));
    await view.findByText('Hatua ya 2 kati ya 3 · AMUA');
    fireEvent.press(view.getByText('Kubali matokeo ya majaribio'));
    fireEvent.press(view.getByText('Thibitisha kukubali'));

    expect(await view.findByText('RECEIPT INCOMPLETE / RISITI HAIJAKAMILIKA')).toBeTruthy();
    expect(
      view.getByText(
        'Tukio la uamuzi limehifadhiwa, lakini mfuatano kamili uliothibitishwa kwa checksum haukuweza kurejeshwa. Hii si risiti iliyokamilika.'
      )
    ).toBeTruthy();
    expect(view.getByText('Jaribu kurejesha risiti tena')).toBeTruthy();
  });

  it('restores the latest durable receipt instead of starting a new draft', async () => {
    const observedAt = '2026-10-11T10:00:00.000Z';
    const observation = {
      aggregateId: 'restored-aggregate',
      observer: 'Demo operator',
      observedAt,
      soilCondition: 'dry' as const,
      rainfallMm: 0,
      leafCondition: 'mild_curl' as const,
      notes: 'Restored synthetic note',
    };
    const recommendation = evaluateObservation(observation);
    const decision = createDecisionRecord({
      aggregateId: observation.aggregateId,
      recommendation,
      branch: 'reject',
      actor: 'Demo owner',
      reason: 'Restored rejection',
      decidedAt: observedAt,
    });
    const events = [
      buildPilotEvent({
        id: 'restored-1',
        aggregateId: observation.aggregateId,
        sequence: 1,
        idempotencyKey: 'restored-observation',
        type: 'observation_recorded',
        priorState: 'observe',
        nextState: 'decide',
        payload: observation,
        fixtureHash: APPROVED_TEST_FIXTURE_ENVELOPE.expectedSha256Hex,
        occurredAt: observedAt,
        language: 'en',
      }),
      buildPilotEvent({
        id: 'restored-2',
        aggregateId: observation.aggregateId,
        sequence: 2,
        idempotencyKey: 'restored-decision',
        type: 'decision_recorded',
        priorState: 'decide',
        nextState: 'receipt',
        payload: decision,
        fixtureHash: APPROVED_TEST_FIXTURE_ENVELOPE.expectedSha256Hex,
        occurredAt: observedAt,
        language: 'en',
      }),
    ];

    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage({ initialEvents: events })}
      />
    );

    expect(await view.findByText('Stage 3 of 3 · RECEIPT')).toBeTruthy();
    expect(view.getByText('Branch: REJECT')).toBeTruthy();
    expect(view.queryByText('Save observation')).toBeNull();
  });

  it('shows a blocking NOT SAVED panel and retains the draft when persistence fails', async () => {
    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage({ failNext: true })}
      />
    );

    await view.findByText('Stage 1 of 3 · OBSERVE');
    fireEvent.press(view.getByLabelText('Dry soil'));
    fireEvent.changeText(view.getByLabelText('Rainfall since last decision in millimeters'), '0');
    fireEvent.press(view.getByLabelText('Mild midday leaf curl'));
    fireEvent.press(view.getByText('Save observation'));

    expect(await view.findByText('NOT SAVED / HAIJAHIFADHIWA')).toBeTruthy();
    expect(view.getByDisplayValue('0')).toBeTruthy();
    expect(view.queryByText('Stage 2 of 3 · DECIDE')).toBeNull();
  });

  it('blocks the route when the durable ledger cannot initialize', async () => {
    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage({ failInitialize: true })}
      />
    );

    expect(await view.findByText('LOCAL RECORD NOT RESTORED / REKODI HAIJAREJESHWA')).toBeTruthy();
    expect(view.queryByText('Save observation')).toBeNull();
  });

  it('keeps critical warnings bilingual while ordinary copy follows the route language', async () => {
    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage()}
      />
    );
    await view.findByText('Stage 1 of 3 · OBSERVE');

    fireEvent.press(view.getByText('Kiswahili'));
    expect(view.getByText('Hatua ya 1 kati ya 3 · ANGALIA')).toBeTruthy();
    expect(view.getByText('01 · UCHUNGUZI WA MKONO')).toBeTruthy();
    expect(view.getByLabelText('Mvua tangu uamuzi uliopita kwa milimita')).toBeTruthy();
    expect(view.getByText('SYNTHETIC DEMO / ONYESHO LA MAJARIBIO')).toBeTruthy();
    expect(
      view.getByText('NOT FIELD-SPECIFIC GUIDANCE / SI MWONGOZO MAHUSUSI WA SHAMBA')
    ).toBeTruthy();

    fireEvent.press(view.getByLabelText('Udongo mkavu'));
    fireEvent.changeText(view.getByLabelText('Mvua tangu uamuzi uliopita kwa milimita'), '0');
    fireEvent.press(view.getByLabelText('Majani yamejikunja kidogo mchana'));
    fireEvent.press(view.getByText('Hifadhi uchunguzi'));

    expect(await view.findByText('Hatua ya 2 kati ya 3 · AMUA')).toBeTruthy();
    expect(view.getByText('02 · UAMUZI WA MMILIKI')).toBeTruthy();
    expect(
      view.getByText('Uchunguzi wa majaribio unaunga mkono ukaguzi wa umwagiliaji wa binadamu.')
    ).toBeTruthy();
    expect(view.getByText('Badilisha kwa sababu ya mmiliki')).toBeTruthy();

    fireEvent.press(view.getByText('Kubali matokeo ya majaribio'));
    expect(view.getByText('Kubali matokeo haya ya majaribio yasiyobadilika?')).toBeTruthy();
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledWith(
      expect.anything(),
      'focus'
    );
    fireEvent.press(view.getByText('Thibitisha kukubali'));

    expect(await view.findByText('Hatua ya 3 kati ya 3 · RISITI')).toBeTruthy();
    expect(view.getByText('03 · RISITI')).toBeTruthy();
    expect(view.getByText('IMEHIFADHIWA · CHECKSUM IMETHIBITISHWA')).toBeTruthy();
    expect(view.getByText('Tawi: KUBALI')).toBeTruthy();
  });

  it('uses authored accessibility announcements and system reduced-motion state', async () => {
    render(
      <IrrigationPilotScreen fixtureEnvelope={BUNDLED_FIXTURE_ENVELOPE} storage={makeStorage()} />
    );

    await waitFor(() => {
      expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalled();
      expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
        expect.stringContaining('Fixture not verified')
      );
    });
  });

  it('focuses validation failures, scrolls enlarged modal content, and restores trigger focus', async () => {
    const view = render(
      <IrrigationPilotScreen
        fixtureEnvelope={APPROVED_TEST_FIXTURE_ENVELOPE}
        storage={makeStorage()}
      />
    );
    await view.findByText('Stage 1 of 3 · OBSERVE');
    const focusSpy = AccessibilityInfo.sendAccessibilityEvent as jest.Mock;
    focusSpy.mockClear();

    fireEvent.press(view.getByText('Save observation'));
    expect(view.getByText('Select the observed soil condition before saving.')).toBeTruthy();
    await waitFor(() => {
      expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
        'Select the observed soil condition before saving.'
      );
      expect(focusSpy).toHaveBeenCalledWith(expect.anything(), 'focus');
    });

    fireEvent.press(view.getByLabelText('Dry soil'));
    fireEvent.changeText(view.getByLabelText('Rainfall since last decision in millimeters'), '0');
    fireEvent.press(view.getByLabelText('Mild midday leaf curl'));
    fireEvent.press(view.getByText('Save observation'));
    await view.findByText('Stage 2 of 3 · DECIDE');

    focusSpy.mockClear();
    fireEvent.press(view.getByText('Accept synthetic result'));
    expect(view.UNSAFE_getAllByType(ScrollView)).toHaveLength(2);
    fireEvent.press(view.getByText('Cancel'));
    await waitFor(() => {
      expect(focusSpy).toHaveBeenCalledWith(expect.anything(), 'focus');
    });
  });

  it('renders safely when the web accessibility focus API is unavailable', async () => {
    const focusApi = AccessibilityInfo.sendAccessibilityEvent;
    Object.defineProperty(AccessibilityInfo, 'sendAccessibilityEvent', {
      configurable: true,
      value: undefined,
    });

    try {
      const view = render(
        <IrrigationPilotScreen fixtureEnvelope={BUNDLED_FIXTURE_ENVELOPE} storage={makeStorage()} />
      );
      expect(
        await view.findByText('FIXTURE NOT VERIFIED / KIELELEZO HAKIJATHIBITISHWA')
      ).toBeTruthy();
    } finally {
      Object.defineProperty(AccessibilityInfo, 'sendAccessibilityEvent', {
        configurable: true,
        value: focusApi,
      });
    }
  });
});
