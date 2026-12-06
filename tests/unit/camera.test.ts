import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeIsometricFraming } from '../../src/render/camera';

describe('Shared Isometric Camera Framing', () => {
  it('auto-frames smaller assets at higher orthographic zoom than larger buildings', () => {
    const crateBox = new THREE.Box3(new THREE.Vector3(-0.6, 0, -0.5), new THREE.Vector3(0.6, 0.9, 0.5));
    const hubBox = new THREE.Box3(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 7, 6));
    const crateFrame = computeIsometricFraming(crateBox, 1000, 800, 'iso-fr');
    const hubFrame = computeIsometricFraming(hubBox, 1000, 800, 'iso-fr');
    expect(crateFrame.zoom).toBeGreaterThan(hubFrame.zoom);
  });
});
