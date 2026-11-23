import * as THREE from 'three';
import { atmosphereColors, type PlanetType } from './sprites';
import { planetScale, presets, type PreviewSize } from './config';

export interface SceneOptions {
  type: PlanetType;
  width: number;
  height: number;
  size: PreviewSize;
  planetSize: number;
  atmosphereOpacity: number;
  atmosphereRadius: number;
  cameraZ: number;
  showStars: boolean;
}

export function createPlanetScene(textureCanvas: HTMLCanvasElement, options: SceneOptions) {
  const { width, height, size, type, atmosphereOpacity, atmosphereRadius, cameraZ, showStars } = options;
  const preset = presets[size];
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
  const framePlanet = (w: number, h: number) => {
    camera.aspect = w / h;
    // Fit the largest planet and its atmosphere with a small margin. Use the
    // same reference radius for every size so smaller planets stay smaller.
    const radius = Math.max(1.25, atmosphereRadius);
    const halfAngle = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect) * 0.98);
    const distance = Math.max(radius / Math.sin(halfAngle), Number.isFinite(cameraZ) && cameraZ > 0 ? cameraZ : 3.35);
    camera.position.set(0, 0, distance);
    camera.updateProjectionMatrix();
  };
  framePlanet(width, height);
  const renderer = new THREE.WebGLRenderer({ antialias: size !== 'sm' && size !== 'xs', alpha: true });
  const resources: Array<{ dispose(): void }> = [];
  try {
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.maxPixelRatio));
    scene.add(new THREE.AmbientLight(0xffffff, 0.38));
    const key = new THREE.DirectionalLight(0xfff8f0, 1.3);
    key.position.set(5, 2, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(6719692, 0.22);
    fill.position.set(-4, -1, -3); scene.add(fill);
    const planet = new THREE.Group(); scene.add(planet);
    if (showStars) {
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(3 * (size === 'sm' || size === 'xs' ? 300 : 900));
      for (let i = 0; i < positions.length; i++) positions[i] = (Math.random() - 0.5) * 90;
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({ color: 0xffffff, size: size === 'sm' || size === 'xs' ? 0.04 : 0.06, transparent: true, opacity: 0.75, sizeAttenuation: true });
      scene.add(new THREE.Points(geometry, material)); resources.push(geometry, material);
    }
    const texture = new THREE.CanvasTexture(textureCanvas);
    texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    resources.push(texture);
    const geometry = new THREE.SphereGeometry(1.25, preset.segments, preset.segments);
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0.04 });
    planet.add(new THREE.Mesh(geometry, material)); resources.push(geometry, material);
    const shellGeometry = new THREE.SphereGeometry(atmosphereRadius, Math.max(24, preset.segments - 16), Math.max(24, preset.segments - 16));
    const shellMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(atmosphereColors[type]), transparent: true, opacity: atmosphereOpacity, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
    planet.add(new THREE.Mesh(shellGeometry, shellMaterial)); resources.push(shellGeometry, shellMaterial);
    const scale = planetScale(options.planetSize);
    planet.scale.set(scale, scale, scale);
    return {
      scene, camera, renderer, planet, scale,
      render: () => renderer.render(scene, camera),
      resize: (w: number, h: number) => {
        if (!w || !h) return;
        framePlanet(w, h); renderer.setSize(w, h);
      },
      dispose: () => { resources.forEach(resource => resource.dispose()); renderer.dispose(); },
    };
  } catch (error) {
    resources.forEach(resource => resource.dispose()); renderer.dispose();
    throw error;
  }
}
