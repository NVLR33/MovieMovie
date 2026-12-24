import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createProjectorFigurine } from "./projector-figurine";
import { createNeonCoupeFigurine } from "./neon-coupe-figurine";
import { createOrbitalRelicFigurine } from "./orbital-relic-figurine";
import { createFrontRowFigurine } from "./front-row-figurine";
import { createExpansionFigurine } from "./collection-expansion-figurines";
import {
  COLLECTIBLE_FIGURINES,
  type FigurineId,
} from "./collectible-figurines";

// Camera and light presets stay in the lazy scene, not the album metadata bundle.
const STUDIOS = {
  "golden-projector": {
    camera: [3.9, 2.8, 5.1],
    targetY: 1.05,
    ambient: 2.4,
    key: 0xffebd1,
    keyPower: 5,
    rim: 0x82cfff,
    fill: 0xf0a6c8,
    fillPower: 1.2,
  },
  "neon-pursuit": {
    camera: [3.7, 2.6, 4.6],
    targetY: 0.6,
    ambient: 1.2,
    key: 0xb8d9ff,
    keyPower: 2.4,
    rim: 0x82cfff,
    fill: 0xff55bb,
    fillPower: 2.4,
  },
  "orbital-relic": {
    camera: [3.8, 2.7, 5.3],
    targetY: 1.38,
    ambient: 1.8,
    key: 0xdbdeff,
    keyPower: 3.5,
    rim: 0xb49eff,
    fill: 0x8f98dd,
    fillPower: 2.2,
  },
  "first-ticket": {
    camera: [3.4, 2.6, 4.9],
    targetY: 1.05,
    ambient: 1.8,
    key: 0xffdbc1,
    keyPower: 3,
    rim: 0xffa677,
    fill: 0xe97f9e,
    fillPower: 1.4,
  },
  "last-take": {
    camera: [3.6, 2.7, 5.0],
    targetY: 0.95,
    ambient: 1.8,
    key: 0xffd9ad,
    keyPower: 3,
    rim: 0xd19075,
    fill: 0xc6a6dd,
    fillPower: 1.4,
  },
  "midnight-screen": {
    camera: [3.5, 2.6, 5.0],
    targetY: 1.1,
    ambient: 1.8,
    key: 0xaed8e8,
    keyPower: 3,
    rim: 0xc49def,
    fill: 0xc6a6dd,
    fillPower: 1.4,
  },
  "star-courier": {
    camera: [3.6, 2.7, 5.2],
    targetY: 1.28,
    ambient: 1.8,
    key: 0xffead0,
    keyPower: 3,
    rim: 0x86cfff,
    fill: 0xc6a6dd,
    fillPower: 1.4,
  },
  "quiet-harbor": {
    camera: [3.8, 2.8, 5.3],
    targetY: 1.25,
    ambient: 1.8,
    key: 0xffe5be,
    keyPower: 3,
    rim: 0x7ecbd4,
    fill: 0xc6a6dd,
    fillPower: 1.4,
  },
  "sky-castle": {
    camera: [3.9, 2.8, 5.3],
    targetY: 1.2,
    ambient: 1.8,
    key: 0xd9dcff,
    keyPower: 3,
    rim: 0xba8fea,
    fill: 0xc6a6dd,
    fillPower: 1.4,
  },
  "above-credits": {
    camera: [3.7, 2.7, 5.3],
    targetY: 1.3,
    ambient: 1.8,
    key: 0xffddaa,
    keyPower: 3,
    rim: 0x91c5d5,
    fill: 0xc6a6dd,
    fillPower: 1.4,
  },
} satisfies Record<
  FigurineId,
  {
    camera: [number, number, number];
    targetY: number;
    ambient: number;
    key: number;
    keyPower: number;
    rim: number;
    fill: number;
    fillPower: number;
  }
>;

export type FigurineController = {
  rotate: (direction: number) => void;
  zoom: (closer: boolean) => void;
  reset: () => void;
  light: (mode: "studio" | "warm") => void;
  animate: (enabled: boolean) => void;
  dispose: () => void;
};
/** Loaded only after an explicit 3D request. No global animation loop or network assets. */
export function mountCollectibleScene(
  host: HTMLElement,
  onFailure: () => void,
  id: FigurineId = "golden-projector",
): FigurineController {
  if (
    typeof ResizeObserver === "undefined" ||
    typeof IntersectionObserver === "undefined"
  )
    throw new Error("3D observers unavailable");
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = "cc-figure-canvas";
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.figure = COLLECTIBLE_FIGURINES[id].key;
  host.appendChild(canvas);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
  const studio = STUDIOS[id];
  const origin = new THREE.Vector3(0, studio.targetY, 0),
    initial = new THREE.Vector3(...studio.camera);
  camera.position.copy(initial);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(origin);
  controls.enablePan = false;
  controls.enableDamping = false;
  controls.minDistance = 3.6;
  controls.maxDistance = 8;
  controls.minPolarAngle = 0.28;
  controls.maxPolarAngle = Math.PI * 0.53;
  controls.rotateSpeed = 0.65;
  const figure: {
    root: THREE.Group;
    reels?: THREE.Group[];
    dispose: () => void;
  } = {
    "golden-projector": createProjectorFigurine,
    "neon-pursuit": createNeonCoupeFigurine,
    "orbital-relic": createOrbitalRelicFigurine,
    "first-ticket": createFrontRowFigurine,
    "last-take": () => createExpansionFigurine("last-take"),
    "midnight-screen": () => createExpansionFigurine("midnight-screen"),
    "star-courier": () => createExpansionFigurine("star-courier"),
    "quiet-harbor": () => createExpansionFigurine("quiet-harbor"),
    "sky-castle": () => createExpansionFigurine("sky-castle"),
    "above-credits": () => createExpansionFigurine("above-credits"),
  }[id]();
  const reels = figure.reels ?? [];
  scene.add(figure.root);
  const ambient = new THREE.HemisphereLight(0xd2e8ff, 0x313146, studio.ambient);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(studio.key, studio.keyPower);
  key.position.set(2.5, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 3;
  key.shadow.camera.bottom = -3;
  key.shadow.normalBias = 0.035;
  scene.add(key);
  const rim = new THREE.DirectionalLight(studio.rim, 4);
  rim.position.set(-3, 2, -3);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(studio.fill, studio.fillPower);
  fill.position.set(-4, 1, 3);
  scene.add(fill);
  const floorMaterial = new THREE.ShadowMaterial({
      color: 0x02030a,
      opacity: 0.4,
    }),
    floorGeometry = new THREE.CircleGeometry(4, 64),
    floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.03;
  floor.receiveShadow = true;
  scene.add(floor);
  let disposed = false,
    visible = document.visibilityState === "visible",
    intersecting = true,
    moving = false,
    raf = 0,
    last = 0;
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  const mayMove = () =>
    moving &&
    !media.matches &&
    !connection?.saveData &&
    visible &&
    intersecting;
  const render = (now = 0) => {
    raf = 0;
    if (disposed || !visible || !intersecting) return;
    if (mayMove()) {
      const dt = last ? Math.min((now - last) / 1000, 0.06) : 0;
      figure.root.rotation.y += dt * 0.22;
      for (const reel of reels) reel.rotation.z -= dt * 0.5;
    }
    last = now;
    try {
      renderer.render(scene, camera);
    } catch {
      onFailure();
      return;
    }
    canvas.dataset.frames = String(Number(canvas.dataset.frames || 0) + 1);
    canvas.dataset.camera = camera.position
      .toArray()
      .map((value) => value.toFixed(3))
      .join(",");
    canvas.dataset.triangles = String(renderer.info.render.triangles);
    canvas.dataset.yaw = figure.root.rotation.y.toFixed(3);
    if (mayMove()) raf = requestAnimationFrame(render);
  };
  const request = () => {
    if (!disposed && !raf && visible && intersecting)
      raf = requestAnimationFrame(render);
  };
  const pauseAndRequest = () => {
    last = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    request();
  };
  const resize = () => {
    if (disposed) return;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    request();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  const intersectionObserver = new IntersectionObserver((entries) => {
    intersecting = entries[0]?.isIntersecting ?? false;
    pauseAndRequest();
  });
  intersectionObserver.observe(host);
  const visibility = () => {
    visible = document.visibilityState === "visible";
    pauseAndRequest();
  };
  const loss = (event: Event) => {
    event.preventDefault();
    if (disposed) return;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    onFailure();
  };
  canvas.addEventListener("webglcontextlost", loss);
  document.addEventListener("visibilitychange", visibility);
  media.addEventListener("change", pauseAndRequest);
  controls.addEventListener("change", request);
  controls.update();
  resize();
  return {
    rotate(direction) {
      figure.root.rotation.y += (Math.sign(direction) * Math.PI) / 8;
      request();
    },
    zoom(closer) {
      const delta = camera.position.clone().sub(controls.target),
        distance = THREE.MathUtils.clamp(
          delta.length() * (closer ? 0.86 : 1.16),
          controls.minDistance,
          controls.maxDistance,
        );
      camera.position.copy(controls.target).add(delta.setLength(distance));
      controls.update();
      request();
    },
    reset() {
      figure.root.rotation.y = 0;
      for (const reel of reels) reel.rotation.z = 0;
      camera.position.copy(initial);
      controls.target.copy(origin);
      controls.update();
      request();
    },
    light(mode) {
      key.color.set(mode === "warm" ? 0xffbc70 : studio.key);
      rim.color.set(mode === "warm" ? 0xfa9771 : studio.rim);
      request();
    },
    animate(enabled) {
      moving = enabled;
      pauseAndRequest();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      media.removeEventListener("change", pauseAndRequest);
      canvas.removeEventListener("webglcontextlost", loss);
      controls.removeEventListener("change", request);
      controls.dispose();
      figure.dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      scene.clear();
    },
  };
}
