import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { sampleWorldHeight } from '../src/world/mapTerrain';
import { useGame } from '../src/game/store';

type Subject = { x: number; z: number; yaw?: number };
type Shot = {
  target: 'hub' | 'hero' | 'rover' | 'hauler' | 'camp' | 'solar' | 'construction';
  angle: number;
  distance: number;
  height: number;
  fov: number;
  across?: number;
  lift?: number;
};
type CaptureWindow = Window & {
  trailerShot?: Shot;
  trailerFrame?: (data: string) => void;
  trailerConstruction?: string;
};

const camera = new PerspectiveCamera(38, 16 / 9, 0.3, 1200);

export function CaptureCamera() {
  useFrame(({ gl, scene, camera: gameCamera, size }) => {
    const host = window as CaptureWindow;
    const shot = host.trailerShot;
    const world = useGame.getState().world;
    let renderCamera = gameCamera;
    if (shot && world) {
      const hub = world.buildings.find((building) => building.type === 'hub');
      const subjects: Record<Shot['target'], Subject | undefined> = {
        hero: world.hero,
        rover: world.rover,
        hauler: world.machines[0],
        solar: world.buildings.find((building) => building.type === 'solar'),
        construction: world.buildings.find((building) => building.id === host.trailerConstruction),
        hub,
        camp: hub && { x: hub.x - 2, z: hub.z + 8 },
      };
      const subject = subjects[shot.target] ?? hub ?? world.hero;
      const x = subject.x + (shot.across ?? 0);
      const z = subject.z;
      const y = sampleWorldHeight(x, z);
      camera.position.set(x + Math.cos(shot.angle) * shot.distance, y + shot.height, z + Math.sin(shot.angle) * shot.distance);
      camera.lookAt(x, y + (shot.lift ?? 1.7), z);
      camera.aspect = size.width / size.height;
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
      renderCamera = camera;
    }
    gl.render(scene, renderCamera);
    const done = host.trailerFrame;
    if (done) {
      host.trailerFrame = undefined;
      done(gl.domElement.toDataURL('image/jpeg', 0.93));
    }
  }, 100);
  return null;
}
