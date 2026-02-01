'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { easing } from 'maath';
import ThreeMeshUI from 'three-mesh-ui';

import RobotoFontJson from './threeMeshUiFonts/Roboto-msdf.json';

const FONT_TEXTURE_URL = '/three-mesh-ui/Roboto-msdf.png';

export function NexusDiegeticPanel({
  title,
  subtitle,
  position,
  visible,
}: {
  title: string;
  subtitle?: string;
  position: THREE.Vector3;
  visible: boolean;
}) {
  const { camera } = useThree();
  const desiredPosition = useRef(new THREE.Vector3());

  const { container, titleText, subtitleText } = useMemo(() => {
    const container = new ThreeMeshUI.Block({
      width: 1.8,
      height: 0.55,
      padding: 0.06,
      justifyContent: 'center',
      textAlign: 'left',
      fontFamily: RobotoFontJson as unknown as string,
      fontTexture: FONT_TEXTURE_URL,
      backgroundColor: new THREE.Color(0x05060a),
      backgroundOpacity: 0.78,
      borderRadius: 0.12,
    });

    const titleText = new ThreeMeshUI.Text({
      content: '',
      fontSize: 0.085,
    });

    const subtitleText = new ThreeMeshUI.Text({
      content: '',
      fontSize: 0.055,
      opacity: 0.75,
    });

    container.add(titleText, subtitleText);

    return { container, titleText, subtitleText };
  }, []);

  useEffect(() => {
    (titleText as unknown as { set: (opts: { content: string }) => void }).set({ content: title });
    (subtitleText as unknown as { set: (opts: { content: string }) => void }).set({ content: subtitle ?? '' });
  }, [subtitle, subtitleText, title, titleText]);

  useFrame((_, delta) => {
    ThreeMeshUI.update();
    if (!visible) return;

    easing.damp3(container.position, desiredPosition.current.copy(position), 0.22, delta);
    container.quaternion.copy(camera.quaternion);
  });

  container.visible = visible;
  return <primitive object={container} />;
}

export default NexusDiegeticPanel;
