import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';

/**
 * Shared Meshopt decoder setup for both the Asset Previewer and the future REBOOT game.
 */
export function configureMeshoptLoader(loader: THREE.Loader): void {
  const gltfLoader = loader as unknown as { setMeshoptDecoder?: (dec: unknown) => void };
  if (typeof gltfLoader.setMeshoptDecoder === 'function') {
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }
}
