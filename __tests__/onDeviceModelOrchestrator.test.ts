import {
  OnDeviceModelOrchestrator,
  DeviceHardwareProfile,
} from '../lib/ai/onDeviceModelOrchestrator';

describe('On-Device AI Model Orchestrator & Footprint Manager', () => {
  let orchestrator: OnDeviceModelOrchestrator;

  beforeEach(() => {
    orchestrator = new OnDeviceModelOrchestrator();
  });

  test('enforces initial APK download footprint strictly below 75 MB ceiling and in 40-60 MB target', () => {
    const footprint = orchestrator.getInitialApkDownloadFootprint();

    expect(footprint.coreRuntimeMb).toBeCloseTo(42.5, 1);
    expect(footprint.bundledModelsMb).toBeCloseTo(12.8, 1);
    expect(footprint.totalInitialDownloadMb).toBeLessThanOrEqual(75.0);
    expect(footprint.fitsWithin75MbCeiling).toBe(true);
    expect(footprint.fitsPreferredTarget).toBe(true);
  });

  test('restricts execution thread count on entry-level Android devices (2GB RAM)', () => {
    const lowEndPhone: DeviceHardwareProfile = {
      deviceBrand: 'Tecno',
      modelName: 'Tecno Spark Go 2024',
      totalRamMb: 2048,
      freeStorageMb: 1200,
      hasNpuDelegate: false,
      osVersion: 'Android 13 Go',
      networkConnectivity: '2G_EDGE',
    };

    const profile = orchestrator.evaluateDeviceExecutionProfile(lowEndPhone);
    expect(profile.executionMode).toBe('LOW_MEMORY_SINGLE_THREAD');
    expect(profile.maxInferenceBatchSize).toBe(1);
    expect(profile.allowAudioSttDownload).toBe(true);
  });

  test('enables hardware NPU delegate on higher-spec devices (4GB+ RAM)', () => {
    const highEndPhone: DeviceHardwareProfile = {
      deviceBrand: 'Samsung',
      modelName: 'Galaxy A34 5G',
      totalRamMb: 6144,
      freeStorageMb: 24000,
      hasNpuDelegate: true,
      osVersion: 'Android 14',
      networkConnectivity: '4G_LTE',
    };

    const profile = orchestrator.evaluateDeviceExecutionProfile(highEndPhone);
    expect(profile.executionMode).toBe('HARDWARE_ACCELERATED_NPU');
    expect(profile.maxInferenceBatchSize).toBe(4);
  });

  test('runs crop disease diagnostic completely offline using quantized INT8 engine', async () => {
    const offlineDevice: DeviceHardwareProfile = {
      deviceBrand: 'Itel',
      modelName: 'Itel A60',
      totalRamMb: 2048,
      freeStorageMb: 800,
      hasNpuDelegate: false,
      osVersion: 'Android 12 Go',
      networkConnectivity: 'OFFLINE',
    };

    const result = await orchestrator.diagnoseCropImage({
      imageUri: 'file:///local/cache/leaf_photo_01.jpg',
      cropHint: 'Coffee',
      hwProfile: offlineDevice,
      cloudFallbackAllowed: false,
    });

    expect(result.isLocalInference).toBe(true);
    expect(result.cascadedToCloud).toBe(false);
    expect(result.confidenceScore).toBeGreaterThanOrEqual(0.75);
    expect(result.diseaseKey).toBe('coffee_berry_disease');
    expect(result.latencyMs).toBeLessThan(300); // Fast on-device inference
  });

  test('manages on-demand Swahili speech-to-text language pack download', async () => {
    const packs = orchestrator.getAvailablePacks();
    expect(packs.length).toBeGreaterThanOrEqual(2);

    const whisperPack = packs.find((p) => p.modelId === 'whisper-tiny-swahili-int8');
    expect(whisperPack).toBeDefined();
    expect(whisperPack?.isDownloadedLocally).toBe(false);

    const downloadRes = await orchestrator.downloadOnDemandPack('whisper-tiny-swahili-int8');
    expect(downloadRes.success).toBe(true);
    expect(downloadRes.model.isDownloadedLocally).toBe(true);
  });
});
