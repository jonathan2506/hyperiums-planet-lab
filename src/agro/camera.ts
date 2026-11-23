import * as THREE from 'three';
import { ringView, type AgroParameters } from './config.ts';

const globeFrameRadius = 1.17;
export const atmosphereRadius = 1.035;
// The largest globe, including its atmosphere, fills 95% of the shorter side.
export const galleryGlobeZoom = 0.95 * globeFrameRadius / atmosphereRadius;

const ringedPose = new THREE.Quaternion().setFromEuler(new THREE.Euler(
  -THREE.MathUtils.degToRad(ringView.elevation), 0, -THREE.MathUtils.degToRad(ringView.positionAngle),
));

export function framePlanet(camera: THREE.OrthographicCamera, p: AgroParameters, aspect: number, moonFit: number) {
  let halfHeight = Math.max(globeFrameRadius / Math.min(1, aspect), moonFit);
  if (p.ringsEnabled) {
    camera.quaternion.copy(ringedPose);
    // Widen the globe framing only as far as the outer ring needs.
    halfHeight = Math.max(halfHeight, (p.ringInner + p.ringWidth) / (0.96 * aspect));
  } else {
    camera.quaternion.identity();
  }
  camera.position.set(0, 0, 4).applyQuaternion(camera.quaternion);
  camera.left = -halfHeight * aspect;
  camera.right = halfHeight * aspect;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.updateProjectionMatrix();
}
