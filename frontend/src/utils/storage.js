import { STORAGE_KEY_INPUT, STORAGE_KEY_OUTPUT, STORAGE_KEY_NOISE, STORAGE_KEY_AVATAR_VRM } from '../constants';

const DEFAULT_DEVICE = { index: null, name: '' };

function parseDevice(value) {
  if (!value || typeof value !== 'object') return DEFAULT_DEVICE;
  return {
    index: value.index ?? null,
    name: value.name ?? '',
  };
}

export function getStoredAudioSettings() {
  try {
    const inputRaw = localStorage.getItem(STORAGE_KEY_INPUT);
    const outputRaw = localStorage.getItem(STORAGE_KEY_OUTPUT);
    const input = inputRaw ? JSON.parse(inputRaw) : null;
    const output = outputRaw ? JSON.parse(outputRaw) : null;
    return {
      inputDevice: parseDevice(input),
      outputDevice: parseDevice(output),
      noiseSuppression: localStorage.getItem(STORAGE_KEY_NOISE) !== 'false',
    };
  } catch {
    return {
      inputDevice: DEFAULT_DEVICE,
      outputDevice: DEFAULT_DEVICE,
      noiseSuppression: true,
    };
  }
}

export function loadStoredDevice(key) {
  try {
    const v = localStorage.getItem(key);
    if (!v) return null;
    const parsed = JSON.parse(v);
    return typeof parsed === 'object' && parsed !== null ? parsed : { index: null, name: '' };
  } catch {
    return null;
  }
}

export function getStoredUrl() {
  try {
    const u = localStorage.getItem(STORAGE_KEY_AVATAR_VRM);
    return u && u.trim() ? u.trim() : null;
  } catch {
    return null;
  }
}
