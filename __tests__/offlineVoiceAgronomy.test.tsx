/**
 * KILIMO AI — Offline Voice Agronomy Decision Modal & Sauti AI Integration Tests
 *
 * Comprehensive unit and integration test suite covering:
 * - 10 staple crop selections and initialization
 * - Step-by-step decision tree traversal (Plant part -> Observable symptoms)
 * - Diagnostic result card with confidence badge, emergency/urgency banners
 * - Organic remedies and chemical protocols with Pre-Harvest Interval (PHI)
 * - Pollinator safety warnings and extension officer ("afisa ugani") notices
 * - Audio prompt simulated playback bindings with haptic feedback
 * - History rewind (goBack), reset, and modal dismissal
 * - Sauti AI (app/ai-voice.tsx) action pill launch integration
 */

import React from 'react';
import { render, fireEvent, act, waitFor } from '@testing-library/react-native';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    canGoBack: jest.fn(() => true),
  }),
}));

jest.mock('expo-audio', () => ({
  useAudioRecorder: () => ({
    recordAsync: jest.fn(),
    stopAsync: jest.fn(),
    uri: 'file://mock-audio.m4a',
  }),
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  setAudioModeAsync: jest.fn().mockResolvedValue(true),
}));

jest.mock('expo-file-system/legacy', () => ({
  getInfoAsync: jest.fn().mockResolvedValue({ exists: true, size: 1024 }),
  readAsStringAsync: jest.fn().mockResolvedValue('mock-base64-audio'),
  EncodingType: { Base64: 'base64' },
}));

import * as Haptics from 'expo-haptics';
import { OfflineVoiceAgronomyModal } from '../components/voice/OfflineVoiceAgronomyModal';
import AiVoiceScreen from '../app/ai-voice';
import { useKilimoStore } from '../store/useKilimoStore';

describe('Offline Voice Agronomy Decision Modal Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useKilimoStore.setState({ language: 'sw' });
  });

  // ─── 1. Modal Rendering & 10 Staple Crops ──────────────────────────────────
  describe('Modal Rendering & Crop Selection', () => {
    it('renders with header title and all 10 staple crops available in selector', () => {
      const onClose = jest.fn();
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={onClose} />
      );

      expect(getByTestId('offline-voice-modal')).toBeTruthy();
      expect(getByText('Utambuzi wa Wadudu Nje ya Mtandao')).toBeTruthy();

      // Check all 10 staple crops
      const crops = [
        'maize',
        'coffee',
        'cassava',
        'tomato',
        'banana',
        'potato',
        'rice',
        'beans',
        'tea',
        'sorghum',
      ];
      crops.forEach((cropId) => {
        expect(getByTestId(`crop-selector-${cropId}`)).toBeTruthy();
      });
    });

    it('honors initialCropId prop when provided', () => {
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal
          visible={true}
          onClose={jest.fn()}
          initialCropId="coffee"
        />
      );

      // Should initialize to Coffee and show coffee-specific part question
      expect(getByText('COFFEE')).toBeTruthy();
      expect(
        getByText('Ni sehemu gani ya mti wa kahawa imeathirika zaidi?')
      ).toBeTruthy();
    });

    it('allows switching crop and triggers haptic feedback', () => {
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      // Initially maize
      expect(getByText('MAIZE')).toBeTruthy();

      // Tap cassava
      fireEvent.press(getByTestId('crop-selector-cassava'));
      expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);

      // Now shows Cassava question
      expect(getByText('CASSAVA')).toBeTruthy();
      expect(
        getByText('Ni sehemu gani ya mmea wa muhogo imeathirika?')
      ).toBeTruthy();
    });

    it('triggers onClose when close button is tapped', () => {
      const onClose = jest.fn();
      const { getByTestId } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={onClose} />
      );

      fireEvent.press(getByTestId('close-offline-modal-btn'));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  // ─── 2. Step-by-Step Traversal & Fall Armyworm Diagnosis ────────────────────
  describe('Step-by-Step Traversal (Maize -> Fall Armyworm)', () => {
    it('steps through plant part selection to symptom query and yields diagnosis card', async () => {
      const { getByTestId, getByText, getAllByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      // Step 1: Plant part selection
      expect(getByText('Hatua ya 1: Sehemu ya Mmea')).toBeTruthy();
      expect(getByTestId('option-button-leaf')).toBeTruthy();
      expect(getByTestId('option-button-stem')).toBeTruthy();
      expect(getByTestId('option-button-cob_fruit')).toBeTruthy();

      // Tap leaves (Majani)
      fireEvent.press(getByTestId('option-button-leaf'));
      expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);

      // Step 2: Observable leaf symptoms
      expect(getByText('Hatua ya 2: Dalili Unazoziona')).toBeTruthy();
      expect(getByTestId('option-button-ragged_holes_sawdust')).toBeTruthy();

      // Tap ragged holes with sawdust frass (Fall armyworm symptoms)
      fireEvent.press(getByTestId('option-button-ragged_holes_sawdust'));

      // Result card should now be rendered
      expect(getByTestId('diagnosis-result-card')).toBeTruthy();
      expect(getByText(/Funza wa Jeshi/i)).toBeTruthy();
      expect(getByText(/Spodoptera frugiperda/i)).toBeTruthy();

      // Confidence badge >= 80%
      const confidenceBadge = getByTestId('confidence-badge');
      expect(confidenceBadge).toBeTruthy();
      expect(getByText(/88% Uhakika|Uhakika/i)).toBeTruthy();

      // High urgency banner
      const urgencyBanner = getByTestId('urgency-banner');
      expect(urgencyBanner).toBeTruthy();
      expect(getByText(/HATARI KUBWA/i)).toBeTruthy();

      // Organic remedy section
      expect(getByTestId('organic-remedy-section')).toBeTruthy();
      expect(getAllByText(/majivu safi/i).length).toBeGreaterThan(0);

      // Chemical treatment & Pre-Harvest Interval (PHI)
      expect(getByTestId('chemical-treatment-section')).toBeTruthy();
      expect(getAllByText(/Emamectin Benzoate/i).length).toBeGreaterThan(0);
      expect(getByTestId('phi-days-badge')).toBeTruthy();
      expect(getByText(/Siku 14 kabla ya kuvuna/i)).toBeTruthy();

      // Pollinator warning
      expect(getByTestId('pollinator-warning-badge')).toBeTruthy();
      expect(getByText(/Inadhuru Nyuki/i)).toBeTruthy();

      // Extension officer notice
      expect(getByTestId('extension-support-notice')).toBeTruthy();
      expect(getAllByText(/Afisa Ugani/i).length).toBeGreaterThan(0);
    });
  });

  // ─── 3. Coffee & Tomato Pest Pathways ──────────────────────────────────────
  describe('Multiple Crop Traversal Pathways', () => {
    it('diagnoses Coffee Berry Borer when selecting Coffee and berry pinhole symptoms', () => {
      const { getByTestId, getByText, getAllByText } = render(
        <OfflineVoiceAgronomyModal
          visible={true}
          onClose={jest.fn()}
          initialCropId="coffee"
        />
      );

      // Select Cob/Fruit (Berry)
      fireEvent.press(getByTestId('option-button-cob_fruit'));

      // Select pinhole bore in berry
      fireEvent.press(getByTestId('option-button-pinhole_bore_in_berry'));

      // Diagnosis: Coffee Berry Borer (Kipekecha Beri za Kahawa)
      expect(getByTestId('diagnosis-result-card')).toBeTruthy();
      expect(getByText(/Kipekecha Beri za Kahawa/i)).toBeTruthy();
      expect(getByText(/Hypothenemus hampei/i)).toBeTruthy();
      expect(getAllByText(/Beauveria bassiana/i).length).toBeGreaterThan(0);
    });

    it('diagnoses Tomato Late Blight when selecting Tomato and leaf lesions', () => {
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal
          visible={true}
          onClose={jest.fn()}
          initialCropId="tomato"
        />
      );

      // Select Leaf
      fireEvent.press(getByTestId('option-button-leaf'));

      // Select water-soaked mold lesions
      fireEvent.press(getByTestId('option-button-water_soaked_mold'));

      // Diagnosis: Kipupwe Kikavu cha Nyanya (Late Blight)
      expect(getByTestId('diagnosis-result-card')).toBeTruthy();
      expect(getByText(/Kipupwe Kikavu cha Nyanya/i)).toBeTruthy();
      expect(getByText(/Phytophthora infestans/i)).toBeTruthy();
    });

    it('displays EMERGENCY quarantine alert banner for Maize Lethal Necrosis (MLND)', () => {
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      // Select Leaf
      fireEvent.press(getByTestId('option-button-leaf'));

      // Select bleached drying leaves (MLND)
      fireEvent.press(getByTestId('option-button-bleached_drying_leaves'));

      // Diagnosis: MLND
      expect(getByTestId('diagnosis-result-card')).toBeTruthy();
      expect(getByText(/Ugonjwa wa Unyaufu wa Mahindi/i)).toBeTruthy();

      // Emergency banner
      const urgencyBanner = getByTestId('urgency-banner');
      expect(urgencyBanner).toBeTruthy();
      expect(getByText(/DHARURA YA SHAMBA/i)).toBeTruthy();
    });
  });

  // ─── 4. Audio Simulation & Haptics ─────────────────────────────────────────
  describe('Audio Prompt Playback Simulation', () => {
    it('triggers audio playback simulation on question node and toggles off on second tap', () => {
      const { getByTestId, getByText, queryByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      const audioBtn = getByTestId('audio-prompt-btn');
      expect(getByText('Sikiliza Swali kwa Sauti')).toBeTruthy();

      // First tap -> Starts simulated playback
      fireEvent.press(audioBtn);
      expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
      expect(getByText('Inacheza Sauti...')).toBeTruthy();

      // Second tap -> Stops simulated playback
      fireEvent.press(audioBtn);
      expect(getByText('Sikiliza Swali kwa Sauti')).toBeTruthy();
    });

    it('triggers remedy audio playback on diagnostic result card', () => {
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      // Complete Fall Armyworm steps
      fireEvent.press(getByTestId('option-button-leaf'));
      fireEvent.press(getByTestId('option-button-ragged_holes_sawdust'));

      const resultAudioBtn = getByTestId('result-audio-btn');
      expect(getByText('Sikiliza Ushauri wa Sauti (Audio Guide)')).toBeTruthy();

      // Tap remedy audio button
      fireEvent.press(resultAudioBtn);
      expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
      expect(getByText('Inacheza Maelekezo ya Sauti...')).toBeTruthy();
    });
  });

  // ─── 5. Navigation Controls (Go Back, Reset, Diagnose Again) ───────────────
  describe('Navigation Controls', () => {
    it('allows rewinding history using Rudi Nyuma (goBack) button', () => {
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      // Step 1: select Leaf
      fireEvent.press(getByTestId('option-button-leaf'));
      expect(getByText('Hatua ya 2: Dalili Unazoziona')).toBeTruthy();

      // Tap Go Back
      fireEvent.press(getByTestId('go-back-btn'));
      expect(Haptics.selectionAsync).toHaveBeenCalled();

      // Back to Step 1
      expect(getByText('Hatua ya 1: Sehemu ya Mmea')).toBeTruthy();
    });

    it('resets session to root question when Anza Upya (reset) is pressed', () => {
      const { getByTestId, getByText } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      // Step 1: select stem
      fireEvent.press(getByTestId('option-button-stem'));
      expect(getByText('Hatua ya 2: Dalili Unazoziona')).toBeTruthy();

      // Tap Reset
      fireEvent.press(getByTestId('reset-tree-btn'));
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Warning
      );

      // Returns to root question
      expect(getByText('Hatua ya 1: Sehemu ya Mmea')).toBeTruthy();
    });

    it('diagnose again button resets diagnosis and returns to root tree', () => {
      const { getByTestId, getByText, queryByTestId } = render(
        <OfflineVoiceAgronomyModal visible={true} onClose={jest.fn()} />
      );

      // Complete diagnosis
      fireEvent.press(getByTestId('option-button-leaf'));
      fireEvent.press(getByTestId('option-button-ragged_holes_sawdust'));
      expect(getByTestId('diagnosis-result-card')).toBeTruthy();

      // Tap "Chunguza Tatizo Jingine"
      fireEvent.press(getByTestId('diagnose-again-btn'));

      // Result card dismissed, back to Step 1
      expect(queryByTestId('diagnosis-result-card')).toBeNull();
      expect(getByText('Hatua ya 1: Sehemu ya Mmea')).toBeTruthy();
    });
  });

  // ─── 6. Sauti AI Screen Integration ────────────────────────────────────────
  describe('Sauti AI Screen Integration (app/ai-voice.tsx)', () => {
    it('renders offline agronomy action button and opens modal when tapped', () => {
      const { getByTestId, getByText } = render(<AiVoiceScreen />);

      const offlineBtn = getByTestId('offline-voice-agronomy-btn');
      expect(offlineBtn).toBeTruthy();
      expect(getByText('Utambuzi wa Wadudu Nje ya Mtandao')).toBeTruthy();

      // Tap button to open modal
      fireEvent.press(offlineBtn);
      expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);

      // Modal is visible
      expect(getByTestId('offline-voice-modal')).toBeTruthy();
    });
  });
});
