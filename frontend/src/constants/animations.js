export const DANCE_KEYWORDS = [
  'танцуй', 'танец', 'потанцуй', 'станцуй', 'dance', 'танцевать', 'пляши', 'затанцуй',
];

export const IDLE_THRESHOLD_MS = 10000;

export const IDLE_ANIMATIONS = [
  'action_crouch', 'anger', 'annoyance', 'confusion',
  'curiosity', 'disappointment', 'disapproval', 'grief',
  'nervousnes3', 'reaction_headshot',
];

export const DANCE_ANIMATIONS = [
  'dance_1', 'dance_2', 'dance_backup', 'dance_dab',
  'dance_gangnam_style', 'dance_headdrop', 'dance_marachinostep',
  'dance_northern_soul_spin', 'dance_ontop', 'dance_pushback', 'dance_rumba',
];

export const BVH_TO_VRM_BONE_MAP = {
  hips: 'hips',
  spine: 'spine',
  chest: 'chest',
  upperChest: 'upperChest',
  neck: 'neck',
  head: 'head',
  leftShoulder: 'leftShoulder',
  leftUpperArm: 'leftUpperArm',
  leftLowerArm: 'leftLowerArm',
  leftHand: 'leftHand',
  rightShoulder: 'rightShoulder',
  rightUpperArm: 'rightUpperArm',
  rightLowerArm: 'rightLowerArm',
  rightHand: 'rightHand',
  leftUpperLeg: 'leftUpperLeg',
  leftLowerLeg: 'leftLowerLeg',
  leftFoot: 'leftFoot',
  leftToes: 'leftToes',
  rightUpperLeg: 'rightUpperLeg',
  rightLowerLeg: 'rightLowerLeg',
  rightFoot: 'rightFoot',
  rightToes: 'rightToes',
};

export const ANIMATION_BASE_URL = `${(import.meta.env.BASE_URL || '/').replace(/\/$/, '')}/animation/`.replace(/\/+/g, '/');

export const FADE_IN_DEFAULT = 0.3;
export const FADE_IN_QUICK = 0.5;
export const MOUTH_AUDIO_MULTIPLIER = 2.5;
export const BLINK_INTERVAL_SEC = 3.5;
export const BLINK_DECAY_RATE = 12;
export const MOUTH_SMOOTHING = 0.3;
