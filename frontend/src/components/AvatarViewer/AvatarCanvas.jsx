import React, { useRef, useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

function Lights() {
  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 4, 5]} intensity={1.2} castShadow />
      <directionalLight position={[-2, 2, 3]} intensity={0.4} />
    </>
  );
}

function TransparentClear() {
  const { gl } = useThree();
  useEffect(() => {
    gl.setClearColor(0x000000, 0);
  }, [gl]);
  return null;
}

function AvatarOrbitControls() {
  const targetVec = useRef(new THREE.Vector3(0, -0.5, 0));
  return (
    <OrbitControls
      target={targetVec.current}
      enablePan={true}
      enableDamping={true}
      dampingFactor={0.1}
      minPolarAngle={0.2}
      maxPolarAngle={Math.PI - 0.15}
      minDistance={0.8}
      maxDistance={5}
      panSpeed={1}
      keyPanSpeed={20}
    />
  );
}

/** Approximate avatar height in world units (group at y=-1.2, scale 1.2 => ~2.4). */
const AVATAR_HEIGHT_WORLD = 2.4;
/** Fraction of viewport height the avatar should fill (leave small margin). */
const AVATAR_FILL_RATIO = 0.9;
const FOV_DEG = 35;
const FOV_RAD = (FOV_DEG * Math.PI) / 180;
const DEFAULT_CAMERA_DISTANCE = AVATAR_HEIGHT_WORLD / AVATAR_FILL_RATIO / (2 * Math.tan(FOV_RAD / 2));

function AvatarFitToView() {
  const { size, camera } = useThree();
  useEffect(() => {
    const visibleHeight = AVATAR_HEIGHT_WORLD / AVATAR_FILL_RATIO;
    const distance = visibleHeight / (2 * Math.tan(FOV_RAD / 2));
    camera.position.set(0, 0.2, distance);
    camera.lookAt(0, -0.5, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

export default function AvatarCanvas({ children, noControls = false, transparent = false, fitAvatarToView = false }) {
  const showControls = !noControls && !fitAvatarToView;
  return (
    <Canvas
      camera={{ position: [0, 0.2, DEFAULT_CAMERA_DISTANCE], fov: FOV_DEG }}
      gl={{ antialias: true, alpha: transparent }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      {transparent ? <TransparentClear /> : <color attach="background" args={['#18181b']} />}
      <Lights />
      {showControls && <AvatarOrbitControls />}
      {fitAvatarToView && <AvatarFitToView />}
      {children}
    </Canvas>
  );
}
