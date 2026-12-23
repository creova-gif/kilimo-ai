import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import NetInfo from '@react-native-community/netinfo';

export interface DeviceHardwareProfile {
  deviceBrand: string;
  modelName: string;
  totalRamMb: number;
  freeStorageMb: number;
  hasNpuDelegate: boolean;
  osVersion: string;
  networkConnectivity: 'OFFLINE' | '2G_EDGE' | '3G_HSPA' | '4G_LTE' | 'WIFI';
}

/**
 * Builds a DeviceHardwareProfile from the real device instead of fabricated
 * specs. Used for honest device-capability reporting (e.g. free storage).
 *
 * Fallback policy: fields expo-device/expo-file-system can't report (mostly
 * web) fall back to conservative values — unknown RAM/storage is treated as
 * constrained rather than assuming flagship hardware.
 */
export async function getDeviceHardwareProfile(opts?: {
  isOffline?: boolean;
}): Promise<DeviceHardwareProfile> {
  const state = await NetInfo.fetch().catch(() => null);

  let networkConnectivity: DeviceHardwareProfile['networkConnectivity'] = 'OFFLINE';
  if (!opts?.isOffline && state?.isConnected) {
    if (state.type === 'wifi' || state.type === 'ethernet') {
      networkConnectivity = 'WIFI';
    } else if (state.type === 'cellular') {
      const gen = (state.details as { cellularGeneration?: string } | null)?.cellularGeneration;
      networkConnectivity = gen === '2g' ? '2G_EDGE' : gen === '3g' ? '3G_HSPA' : '4G_LTE';
    }
  }

  const totalRamMb = Device.totalMemory ? Math.round(Device.totalMemory / (1024 * 1024)) : 2048; // unknown → assume constrained (low-end target devices)

  let freeStorageMb = 512; // unknown → mid-low, still permits small model packs
  try {
    const bytes = await FileSystem.getFreeDiskStorageAsync();
    if (typeof bytes === 'number' && bytes > 0) {
      freeStorageMb = Math.round(bytes / (1024 * 1024));
    }
  } catch {
    // keep fallback
  }

  return {
    deviceBrand: Device.brand ?? 'Unknown',
    modelName: Device.modelName ?? Device.modelId ?? 'Unknown',
    totalRamMb,
    freeStorageMb,
    // No reliable NPU-delegate detection across RN runtimes — conservative false.
    hasNpuDelegate: false,
    osVersion: Device.osVersion ?? 'unknown',
    networkConnectivity,
  };
}
