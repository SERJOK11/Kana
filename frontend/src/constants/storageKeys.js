export const STORAGE_KEY_INPUT = 'kana_audio_input_device';
export const STORAGE_KEY_OUTPUT = 'kana_audio_output_device';
export const STORAGE_KEY_NOISE = 'kana_noise_suppression';
export const STORAGE_KEY_AVATAR_VRM = 'kana_avatar_vrm_url';

export const DEFAULT_AVATAR_URL =
  import.meta.env.VITE_AVATAR_VRM_URL ||
  `${(import.meta.env.BASE_URL || '/').replace(/\/$/, '')}/avatar/model2.vrm`.replace(/\/+/g, '/');
