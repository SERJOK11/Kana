import React, { useRef, useState, useEffect, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useAudio, useChatActivity, useConnection } from '../../context/AssistantContext';
import { useWidgetAssistantState } from '../../context/WidgetAssistantStateContext';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
import * as THREE from 'three';
import {
  ANIMATION_BASE_URL,
  BVH_TO_VRM_BONE_MAP,
  IDLE_ANIMATIONS,
  DANCE_ANIMATIONS,
  FADE_IN_DEFAULT,
  FADE_IN_QUICK,
  MOUTH_AUDIO_MULTIPLIER,
  BLINK_INTERVAL_SEC,
  BLINK_DECAY_RATE,
  MOUTH_SMOOTHING,
} from '../../constants';

function AvatarScene({ vrmUrl, onLoadError, onLoaded, onLoadProgress }) {
  const groupRef = useRef(null);
  const vrmRef = useRef(null);
  const mixerRef = useRef(null);
  const currentActionRef = useRef(null);
  const lookAtTargetRef = useRef(new THREE.Object3D());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const loadStartRef = useRef(0);
  const animationCacheRef = useRef({});
  const idleTimerRef = useRef(null);
  const prevIsListeningRef = useRef(false);
  const isIdleRef = useRef(false);
  const mouthWeightRef = useRef(0);
  const blinkAccumRef = useRef(0);
  const blinkWeightRef = useRef(0);
  const hasAaRef = useRef(null);
  const hasBlinkRef = useRef(null);

  const bvhLoaderRef = useRef(null);
  const gltfLoaderRef = useRef(null);
  /** URL, для которого идёт загрузка; устаревшие колбэки не добавляют модель в сцену */
  const activeLoadUrlRef = useRef(null);
  const onLoadErrorRef = useRef(onLoadError);
  const onLoadedRef = useRef(onLoaded);
  const onLoadProgressRef = useRef(onLoadProgress);
  onLoadErrorRef.current = onLoadError;
  onLoadedRef.current = onLoaded;
  onLoadProgressRef.current = onLoadProgress;

  const widgetState = useWidgetAssistantState();
  const mainAudio = useAudio();
  const mainChat = useChatActivity();
  const mainConnection = useConnection();
  const isListening = widgetState ? widgetState.isListening : mainAudio.isListening;
  const audioLevel = widgetState ? widgetState.audioLevel : mainChat.audioLevel;
  const isIdle = widgetState ? widgetState.isIdle : mainChat.isIdle;
  const sentenceEnded = widgetState ? widgetState.sentenceEnded : mainChat.sentenceEnded;
  const clearSentenceEnded = widgetState ? widgetState.clearSentenceEnded : mainChat.clearSentenceEnded;
  const danceRequested = widgetState ? widgetState.danceRequested : mainChat.danceRequested;
  const clearDanceRequested = widgetState ? widgetState.clearDanceRequested : mainChat.clearDanceRequested;
  const connectionStatus = widgetState ? widgetState.connectionStatus : mainConnection.connectionStatus;
  const { scene, camera } = useThree();
  const sceneRef = useRef(scene);
  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);
  const prevConnectionStatusRef = useRef(connectionStatus);
  const cursorWorldRef = useRef(new THREE.Vector3(0, 0.25, 1.4));
  const screenCursorRef = useRef({ x: 0, y: 0 });
  const screenSizeRef = useRef({ width: 0, height: 0 });
  const LOOK_AT_LERP = 0.06;
  const LOOK_AT_BOUNDS = { x: 0.55, yMin: -0.15, yMax: 0.65, zMin: 0.9, zMax: 2 };
  const HEAD_YAW_LIMIT = 58;
  const HEAD_PITCH_LIMIT = 42;
  const HEAD_SLERP = 0.14;
  const restHeadLocalQuatRef = useRef(null);
  const headLookAtEulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const headLookAtQuatRef = useRef(new THREE.Quaternion());
  const headCurrentQuatRef = useRef(new THREE.Quaternion());
  const BODY_YAW_LIMIT_DEG = 25;
  const BODY_SLERP = 0.06;
  const restHipsLocalQuatRef = useRef(null);
  const bodyYawCurrentRef = useRef(0);
  const bodyYawEulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const bodyYawQuatRef = useRef(new THREE.Quaternion());
  const hipsCurrentQuatRef = useRef(new THREE.Quaternion());

  const loadBvhAnimation = useCallback(async (animName) => {
    if (animationCacheRef.current[animName]) return animationCacheRef.current[animName];
    const vrm = vrmRef.current;
    if (!vrm) return null;

    try {
      if (!bvhLoaderRef.current) bvhLoaderRef.current = new BVHLoader();
      const bvhLoader = bvhLoaderRef.current;
      const url = `${ANIMATION_BASE_URL}${animName}.bvh`;
      const bvh = await new Promise((resolve, reject) => {
        bvhLoader.load(url, resolve, undefined, reject);
      });

      const clip = bvh.clip;
      const retargetedTracks = [];
      const rootBones = ['hips', 'Hips'];

      for (const track of clip.tracks) {
        const parts = track.name.split('.');
        const bvhBoneName = parts[0];
        const property = parts.slice(1).join('.');
        const isRoot = rootBones.includes(bvhBoneName);
        if (isRoot && (property === 'position' || property.startsWith('position'))) continue;

        const vrmBoneName = BVH_TO_VRM_BONE_MAP[bvhBoneName] ?? bvhBoneName;
        const vrmBone = vrm.humanoid?.getNormalizedBoneNode(vrmBoneName);
        if (!vrmBone) continue;

        const newTrack = track.clone();
        newTrack.name = `${vrmBone.name}.${property}`;
        retargetedTracks.push(newTrack);
      }

      if (retargetedTracks.length === 0) {
        console.warn(`No valid tracks found for animation: ${animName}`);
        return null;
      }

      const retargetedClip = new THREE.AnimationClip(animName, clip.duration, retargetedTracks);
      animationCacheRef.current[animName] = retargetedClip;
      return retargetedClip;
    } catch (err) {
      console.warn(`Failed to load animation ${animName}:`, err);
      return null;
    }
  }, []);

  const playAnimation = useCallback(
    async (animName, options = {}) => {
      const { loop = false, fadeIn = FADE_IN_DEFAULT, fadeOut = FADE_IN_DEFAULT } = options;
      const vrm = vrmRef.current;
      const mixer = mixerRef.current;
      if (animName === 'anger3') {
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AvatarScene.jsx:playAnimation(anger3)',message:'playAnimation anger3',data:{hasVrm:!!vrm,hasMixer:!!mixer},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'H3'})}).catch(()=>{});
        // #endregion
      }
      if (!vrm || !mixer) return;

      const clip = await loadBvhAnimation(animName);
      if (!clip) return;

      if (currentActionRef.current) currentActionRef.current.fadeOut(fadeOut);

      const action = mixer.clipAction(clip);
      action.reset();
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
      action.clampWhenFinished = !loop;
      action.fadeIn(fadeIn);
      action.play();
      currentActionRef.current = action;

      if (!loop) {
        const onFinished = () => {
          mixer.removeEventListener('finished', onFinished);
          playAnimation('neutral', { loop: true, fadeIn: FADE_IN_QUICK });
        };
        mixer.addEventListener('finished', onFinished);
      }
    },
    [loadBvhAnimation]
  );

  const startIdleTimer = useCallback(
    (firstDelayShort = false) => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      const scheduleNext = (useShortDelay) => {
        const delay = useShortDelay ? 1000 : 30000 + Math.random() * 10000;
        idleTimerRef.current = setTimeout(() => {
          if (!isIdleRef.current) return;
          const randomAnim = IDLE_ANIMATIONS[Math.floor(Math.random() * IDLE_ANIMATIONS.length)];
          playAnimation(randomAnim, { loop: false });
          scheduleNext(false);
        }, delay);
      };
      scheduleNext(firstDelayShort);
    },
    [playAnimation]
  );

  const stopIdleTimer = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const loadVrm = useCallback(
    (url) => {
      if (!url) return;
      // #region agent log
      fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AvatarScene.jsx:loadVrm start',message:'loadVrm called',data:{urlLen:url.length,isBlob:url.startsWith('blob:')},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'H4'})}).catch(()=>{});
      // #endregion
      activeLoadUrlRef.current = url;
      setLoading(true);
      setError(null);
      onLoadErrorRef.current?.(null);
      loadStartRef.current = Date.now();
      onLoadProgressRef.current?.({ percent: 0, loaded: 0, total: 0 });

      if (!gltfLoaderRef.current) {
        gltfLoaderRef.current = new GLTFLoader();
        gltfLoaderRef.current.register((parser) => new VRMLoaderPlugin(parser));
      }
      const loader = gltfLoaderRef.current;

      const disposeVrmScene = (vrm) => {
        if (!vrm?.scene) return;
        if (vrm.scene.parent) vrm.scene.parent.remove(vrm.scene);
        vrm.scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
      };

      loader.load(
        url,
        (gltf) => {
          if (activeLoadUrlRef.current !== url) {
            disposeVrmScene(gltf.userData.vrm);
            return;
          }
          const elapsed = (Date.now() - loadStartRef.current) / 1000;
          const vrm = gltf.userData.vrm;
          // #region agent log
          fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AvatarScene.jsx:load success',message:'loader success',data:{hasVrm:!!vrm,hasGroupRef:!!groupRef.current},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'H2-H5'})}).catch(()=>{});
          // #endregion
          if (!vrm) {
            setError('Invalid VRM');
            onLoadErrorRef.current?.('Invalid VRM');
            setLoading(false);
            return;
          }
          try {
            const prevVrm = vrmRef.current;
            if (prevVrm) {
              sceneRef.current?.remove(lookAtTargetRef.current);
              disposeVrmScene(prevVrm);
            }
            vrmRef.current = vrm;
            mixerRef.current = new THREE.AnimationMixer(vrm.scene);

            if (groupRef.current) groupRef.current.add(vrm.scene);
            if (vrm.lookAt) {
              lookAtTargetRef.current.position.set(0, 0.25, 1.4);
              sceneRef.current?.add(lookAtTargetRef.current);
              vrm.lookAt.target = lookAtTargetRef.current;
              vrm.lookAt.autoUpdate = true;
            }
            const rawHead = vrm.humanoid?.getRawBoneNode('head');
            restHeadLocalQuatRef.current = rawHead ? rawHead.quaternion.clone() : null;
            if (restHeadLocalQuatRef.current) headCurrentQuatRef.current.copy(restHeadLocalQuatRef.current);
            const rawHips = vrm.humanoid?.getRawBoneNode('hips');
            restHipsLocalQuatRef.current = rawHips ? rawHips.quaternion.clone() : null;
            if (restHipsLocalQuatRef.current) {
              hipsCurrentQuatRef.current.copy(restHipsLocalQuatRef.current);
            }
            bodyYawCurrentRef.current = 0;
            setLoading(false);
            onLoadedRef.current?.(elapsed);
            hasAaRef.current = null;
            hasBlinkRef.current = null;
          } catch (e) {
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AvatarScene.jsx:load success catch',message:'load callback throw',data:{err:String(e?.message||e)},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'H2'})}).catch(()=>{});
            // #endregion
            setError(e?.message || 'Load failed');
            onLoadErrorRef.current?.(e?.message || 'Load failed');
            setLoading(false);
          }
        },
        (progress) => {
          const total = progress.total || 1;
          const loaded = progress.loaded || 0;
          const percent = total > 0 ? Math.min(100, (100 * loaded) / total) : 0;
          onLoadProgressRef.current?.({ percent, loaded, total });
        },
        (err) => {
          // #region agent log
          fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AvatarScene.jsx:load error',message:'loader error',data:{err:String(err?.message||err)},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'H1'})}).catch(()=>{});
          // #endregion
          const msg = err?.message || 'Failed to load VRM';
          setError(msg);
          onLoadErrorRef.current?.(msg);
          setLoading(false);
        }
      );

      return () => {
        loader.manager.onLoad = () => {};
        loader.manager.onError = () => {};
      };
    },
    []
  );

  useEffect(() => {
    const onMouseMove = (e) => {
      screenCursorRef.current.x = e.clientX;
      screenCursorRef.current.y = e.clientY;
    };
    let removeIpc = () => {};
    if (typeof window !== 'undefined') {
      screenCursorRef.current.x = window.innerWidth / 2;
      screenCursorRef.current.y = window.innerHeight / 2;
      window.addEventListener('mousemove', onMouseMove);
      try {
        const electron = typeof require !== 'undefined' ? require('electron') : null;
        if (electron?.ipcRenderer) {
          const handler = (_e, data) => {
            if (data?.x != null) screenCursorRef.current.x = data.x;
            if (data?.y != null) screenCursorRef.current.y = data.y;
            if (data?.screenWidth != null) screenSizeRef.current.width = data.screenWidth;
            if (data?.screenHeight != null) screenSizeRef.current.height = data.screenHeight;
          };
          electron.ipcRenderer.on('cursor-screen-position', handler);
          removeIpc = () => electron.ipcRenderer.removeListener('cursor-screen-position', handler);
        }
      } catch (_) {}
      return () => {
        window.removeEventListener('mousemove', onMouseMove);
        removeIpc();
      };
    }
  }, []);

  useEffect(() => {
    loadVrm(vrmUrl);
    return () => {
      activeLoadUrlRef.current = null;
      stopIdleTimer();
      restHeadLocalQuatRef.current = null;
      restHipsLocalQuatRef.current = null;
      bodyYawCurrentRef.current = 0;
      sceneRef.current?.remove(lookAtTargetRef.current);
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      if (vrmRef.current) {
        const vrm = vrmRef.current;
        if (vrm.scene.parent) vrm.scene.parent.remove(vrm.scene);
        vrm.scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
        vrmRef.current = null;
      }
    };
  }, [vrmUrl, loadVrm, stopIdleTimer]);

  useEffect(() => {
    if (isListening && !prevIsListeningRef.current) {
      playAnimation('action_greeting', { loop: false });
    } else if (!isListening && prevIsListeningRef.current) {
      stopIdleTimer();
      playAnimation('neutral', { loop: true });
    }
    prevIsListeningRef.current = isListening;
  }, [isListening, playAnimation, stopIdleTimer]);

  useEffect(() => {
    isIdleRef.current = isIdle && isListening;
    if (isIdle && isListening) startIdleTimer(true);
    else stopIdleTimer();
  }, [isIdle, isListening, startIdleTimer, stopIdleTimer]);

  useEffect(() => {
    if (sentenceEnded) {
      playAnimation('pride', { loop: false });
      clearSentenceEnded();
    }
  }, [sentenceEnded, clearSentenceEnded, playAnimation]);

  useEffect(() => {
    if (danceRequested) {
      const randomDance = DANCE_ANIMATIONS[Math.floor(Math.random() * DANCE_ANIMATIONS.length)];
      playAnimation(randomDance, { loop: false, fadeIn: FADE_IN_QUICK });
      clearDanceRequested();
    }
  }, [danceRequested, clearDanceRequested, playAnimation]);

  useEffect(() => {
    const prev = prevConnectionStatusRef.current;
    prevConnectionStatusRef.current = connectionStatus;
    // #region agent log
    fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AvatarScene.jsx:connectionStatus effect',message:'connectionStatus change',data:{prev,connectionStatus,willPlayAnger:prev==='connected'&&connectionStatus==='disconnected'},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'H1-H3'})}).catch(()=>{});
    // #endregion
    if (prev === 'connected' && connectionStatus === 'disconnected') {
      playAnimation('anger3', { loop: false });
    }
  }, [connectionStatus, playAnimation]);

  useFrame((state, delta) => {
    const vrm = vrmRef.current;
    const mixer = mixerRef.current;
    if (!vrm) return;

    if (vrm.lookAt && lookAtTargetRef.current) {
      const sx = screenCursorRef.current.x;
      const sy = screenCursorRef.current.y;
      const w = screenSizeRef.current.width > 0 ? screenSizeRef.current.width : (typeof window !== 'undefined' ? window.innerWidth : 1);
      const h = screenSizeRef.current.height > 0 ? screenSizeRef.current.height : (typeof window !== 'undefined' ? window.innerHeight : 1);
      const t = w > 0 ? Math.max(0, Math.min(1, sx / w)) : 0.5;
      const u = h > 0 ? Math.max(0, Math.min(1, sy / h)) : 0.5;
      cursorWorldRef.current.x = THREE.MathUtils.lerp(-LOOK_AT_BOUNDS.x, LOOK_AT_BOUNDS.x, t);
      cursorWorldRef.current.y = THREE.MathUtils.lerp(LOOK_AT_BOUNDS.yMax, LOOK_AT_BOUNDS.yMin, u);
      cursorWorldRef.current.z = (LOOK_AT_BOUNDS.zMin + LOOK_AT_BOUNDS.zMax) / 2;
      cursorWorldRef.current.x = THREE.MathUtils.clamp(cursorWorldRef.current.x, -LOOK_AT_BOUNDS.x, LOOK_AT_BOUNDS.x);
      cursorWorldRef.current.y = THREE.MathUtils.clamp(cursorWorldRef.current.y, LOOK_AT_BOUNDS.yMin, LOOK_AT_BOUNDS.yMax);
      cursorWorldRef.current.z = THREE.MathUtils.clamp(cursorWorldRef.current.z, LOOK_AT_BOUNDS.zMin, LOOK_AT_BOUNDS.zMax);
      lookAtTargetRef.current.position.lerp(cursorWorldRef.current, LOOK_AT_LERP);
    }

    if (mixer) mixer.update(delta);

    // VRM update: copies normalized→raw, SpringBone, lookAt (eyes, updates yaw/pitch)
    vrm.update(delta);

    // Apply head rotation from lookAt yaw/pitch to raw head (mesh is skinned to raw bones), with smoothing to reduce jitter
    if (vrm.lookAt && vrm.humanoid && restHeadLocalQuatRef.current) {
      try {
        const rawHead = vrm.humanoid.getRawBoneNode('head');
        if (rawHead) {
          const yaw = THREE.MathUtils.clamp(vrm.lookAt.yaw, -HEAD_YAW_LIMIT, HEAD_YAW_LIMIT);
          const pitch = THREE.MathUtils.clamp(vrm.lookAt.pitch, -HEAD_PITCH_LIMIT, HEAD_PITCH_LIMIT);
          headLookAtEulerRef.current.set(
            THREE.MathUtils.DEG2RAD * pitch,
            THREE.MathUtils.DEG2RAD * yaw,
            0,
            'YXZ'
          );
          headLookAtQuatRef.current.setFromEuler(headLookAtEulerRef.current);
          const targetQuat = restHeadLocalQuatRef.current.clone().multiply(headLookAtQuatRef.current);
          headCurrentQuatRef.current.slerp(targetQuat, HEAD_SLERP);
          rawHead.quaternion.copy(headCurrentQuatRef.current);
        }
      } catch (headErr) {
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AvatarScene.jsx:useFrame head rotation',message:'head rotation error',data:{err:String(headErr?.message||headErr)},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'H3'})}).catch(()=>{});
        // #endregion
      }
    }

    // Body (hips) rotation toward cursor for large screens (4K, 28")
    if (vrm.humanoid && restHipsLocalQuatRef.current && lookAtTargetRef.current) {
      try {
        const rawHips = vrm.humanoid.getRawBoneNode('hips');
        if (rawHips) {
          const tx = lookAtTargetRef.current.position.x;
          const tz = lookAtTargetRef.current.position.z;
          const targetYawRad = Math.atan2(tx, tz);
          const targetYawDeg = THREE.MathUtils.radToDeg(targetYawRad);
          const clampedYawDeg = THREE.MathUtils.clamp(targetYawDeg, -BODY_YAW_LIMIT_DEG, BODY_YAW_LIMIT_DEG);
          const clampedYawRad = THREE.MathUtils.degToRad(clampedYawDeg);
          bodyYawCurrentRef.current += (clampedYawRad - bodyYawCurrentRef.current) * BODY_SLERP;
          bodyYawEulerRef.current.set(0, bodyYawCurrentRef.current, 0, 'YXZ');
          bodyYawQuatRef.current.setFromEuler(bodyYawEulerRef.current);
          const targetHipsQuat = restHipsLocalQuatRef.current.clone().multiply(bodyYawQuatRef.current);
          hipsCurrentQuatRef.current.slerp(targetHipsQuat, BODY_SLERP);
          rawHips.quaternion.copy(hipsCurrentQuatRef.current);
        }
      } catch (_) {}
    }

    const em = vrm.expressionManager;
    if (!em) return;

    if (hasAaRef.current === null) hasAaRef.current = em.getExpression('aa') != null;
    if (hasBlinkRef.current === null) hasBlinkRef.current = em.getExpression('blink') != null;

    const mouthTarget = Math.min(1, audioLevel * MOUTH_AUDIO_MULTIPLIER);
    mouthWeightRef.current += (mouthTarget - mouthWeightRef.current) * MOUTH_SMOOTHING;
    if (hasAaRef.current) em.setValue('aa', mouthWeightRef.current);

    blinkAccumRef.current += delta;
    if (blinkAccumRef.current > BLINK_INTERVAL_SEC) {
      blinkAccumRef.current = 0;
      blinkWeightRef.current = 1;
    }
    if (blinkWeightRef.current > 0) {
      blinkWeightRef.current = Math.max(0, blinkWeightRef.current - delta * BLINK_DECAY_RATE);
      if (hasBlinkRef.current) em.setValue('blink', blinkWeightRef.current);
    }
  });

  if (error) return null;

  return (
    <group ref={groupRef} position={[0, -1.6, 0]} scale={1.3}>
      {loading && (
        <mesh>
          <boxGeometry args={[0.1, 0.1, 0.1]} />
          <meshBasicMaterial color="#334155" wireframe />
        </mesh>
      )}
    </group>
  );
}

export default AvatarScene;
