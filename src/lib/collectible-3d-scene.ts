import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createProjectorFigurine } from "./projector-figurine";

export type FigurineController = {
  rotate: (direction: number) => void;
  zoom: (closer: boolean) => void;
  reset: () => void;
  light: (mode: "studio" | "warm") => void;
  animate: (enabled: boolean) => void;
  dispose: () => void;
};
/** Loaded only after an explicit 3D request. No global animation loop or network assets. */
export function mountProjectorScene(
  host: HTMLElement,
  onFailure: () => void,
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
  canvas.dataset.figure = "projector";
  host.appendChild(canvas);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
  const origin = new THREE.Vector3(0, 1.05, 0),
    initial = new THREE.Vector3(3.9, 2.8, 5.1);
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
  const figure = createProjectorFigurine();
  scene.add(figure.root);
  const ambient = new THREE.HemisphereLight(0xd2e8ff, 0x313146, 2.4);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xffebd1, 5);
  key.position.set(2.5, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 3;
  key.shadow.camera.bottom = -3;
  key.shadow.normalBias = 0.035;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x82cfff, 4);
  rim.position.set(-3, 2, -3);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xf0a6c8, 1.2);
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
      for (const reel of figure.reels) reel.rotation.z -= dt * 0.5;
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
      for (const reel of figure.reels) reel.rotation.z = 0;
      camera.position.copy(initial);
      controls.target.copy(origin);
      controls.update();
      request();
    },
    light(mode) {
      key.color.set(mode === "warm" ? 0xffbc70 : 0xffebd1);
      rim.color.set(mode === "warm" ? 0xfa9771 : 0x82cfff);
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
