import * as THREE from "three";

/** Original unbranded coupe: solid low-poly geometry, no downloaded models or textures. */
export function createNeonCoupeFigurine() {
  const root = new THREE.Group();
  root.name = "moviemovie-low-poly-neon-coupe";
  const wheels: THREE.Group[] = [];
  const material = (color: number, metalness = 0.2, roughness = 0.4) =>
    new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      flatShading: true,
    });
  const blue = material(0x225a9e, 0.5, 0.32),
    trim = material(0x101c2b),
    rubber = material(0x121827, 0, 0.85),
    alloy = material(0xb0c9dc, 0.65, 0.3),
    glass = material(0x183b55, 0.4, 0.2),
    road = material(0x182332, 0.25, 0.32),
    base = material(0x101622),
    stripe = material(0x93c5d1, 0.15, 0.55);
  const glow = (color: number, intensity = 0.8) =>
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      toneMapped: false,
      roughness: 0.35,
      flatShading: true,
    });
  const cyan = glow(0x38dae7),
    pink = glow(0xef4fa9),
    red = glow(0xf34466),
    headlight = glow(0xb4edff, 1.2);
  function mesh(
    geometry: THREE.BufferGeometry,
    mat: THREE.Material,
    position: [number, number, number],
    name: string,
    parent: THREE.Object3D = root,
  ) {
    const object = new THREE.Mesh(geometry, mat);
    object.name = name;
    object.position.set(...position);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function box(
    size: [number, number, number],
    position: [number, number, number],
    mat: THREE.Material,
    name: string,
    parent: THREE.Object3D = root,
  ) {
    return mesh(new THREE.BoxGeometry(...size), mat, position, name, parent);
  }
  function profile(
    points: [number, number][],
    depth: number,
    mat: THREE.Material,
    name: string,
  ) {
    const shape = new THREE.Shape();
    points.forEach(([x, y], i) =>
      i ? shape.lineTo(x, y) : shape.moveTo(x, y),
    );
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      steps: 1,
      bevelEnabled: false,
      curveSegments: 1,
    });
    geometry.translate(0, 0, -depth / 2);
    return mesh(geometry, mat, [0, 0, 0], name);
  }
  // Cut-corner road plinth, not a circular pedestal reused from the projector.
  const outline: [number, number][] = [
    [-1.65, -0.75],
    [-1.45, -0.95],
    [1.45, -0.95],
    [1.65, -0.75],
    [1.65, 0.75],
    [1.45, 0.95],
    [-1.45, 0.95],
    [-1.65, 0.75],
  ];
  const roadShape = new THREE.Shape(
    outline.map(([x, z]) => new THREE.Vector2(x, z)),
  );
  const plinthGeometry = new THREE.ExtrudeGeometry(roadShape, {
    depth: 0.16,
    bevelEnabled: false,
    steps: 1,
  });
  plinthGeometry.rotateX(-Math.PI / 2);
  mesh(plinthGeometry, base, [0, 0.04, 0], "road-plinth");
  const surfaceGeometry = plinthGeometry.clone();
  surfaceGeometry.scale(0.97, 0.2, 0.95);
  mesh(surfaceGeometry, road, [0, 0.2, 0], "wet-road");
  for (const z of [-0.84, 0.84]) {
    box(
      [2.9, 0.025, 0.025],
      [0, 0.225, z],
      z > 0 ? cyan : pink,
      "neon-road-edge",
    );
    for (const x of [-1.05, 0, 1.05])
      box([0.43, 0.008, 0.045], [x, 0.24, z * 0.82], stripe, "lane-mark");
  }
  // Stylised wet-road highlights are solid inlaid shapes, not texture maps/reflections.
  for (const [x, z, length] of [
    [-0.6, 0.61, 0.5],
    [0.55, 0.7, 0.75],
    [0.1, -0.68, 0.6],
  ] as const)
    box(
      [length, 0.006, 0.035],
      [x, 0.239, z],
      z > 0 ? cyan : pink,
      "neon-road-inlay",
    );
  // Wheel-arch cutouts are built into the side profile instead of painting them on.
  profile(
    [
      [-1.36, 0.46],
      [-1.18, 0.46],
      [-1.13, 0.65],
      [-1.02, 0.74],
      [-0.73, 0.74],
      [-0.6, 0.64],
      [-0.56, 0.46],
      [0.56, 0.46],
      [0.6, 0.64],
      [0.73, 0.74],
      [1.02, 0.74],
      [1.13, 0.65],
      [1.18, 0.46],
      [1.36, 0.46],
      [1.38, 0.65],
      [1.16, 0.8],
      [-1.24, 0.8],
      [-1.38, 0.68],
    ],
    1.06,
    blue,
    "coupe-body",
  );
  profile(
    [
      [-0.76, 0.8],
      [-0.38, 1.19],
      [0.27, 1.19],
      [0.76, 0.8],
    ],
    0.88,
    glass,
    "glass-cabin",
  );
  box([0.72, 0.045, 0.94], [-0.06, 1.2, 0], blue, "roof");
  for (const z of [-0.46, 0.46]) {
    box([0.055, 0.39, 0.035], [-0.1, 1.0, z], blue, "window-pillar");
    const rearPillar = box(
      [0.055, 0.55, 0.035],
      [-0.56, 1.0, z],
      blue,
      "rear-pillar",
    );
    rearPillar.rotation.z = -0.77;
    const frontPillar = box(
      [0.055, 0.63, 0.035],
      [0.52, 1.0, z],
      blue,
      "front-pillar",
    );
    frontPillar.rotation.z = 0.9;
    box([0.3, 0.025, 0.035], [-0.25, 0.77, z * 1.2], alloy, "door-handle");
    box([1.08, 0.065, 0.08], [0, 0.45, z * 1.22], trim, "side-skirt");
    box(
      [0.95, 0.018, 0.025],
      [0, 0.41, z * 1.26],
      z > 0 ? cyan : pink,
      "underglow",
    );
    box([0.15, 0.07, 0.13], [0.55, 0.86, z * 1.28], blue, "wing-mirror");
  }
  for (const x of [-0.87, 0.87])
    for (const z of [-0.57, 0.57]) {
      const wheel = new THREE.Group();
      wheel.name = `wheel-${x < 0 ? "rear" : "front"}-${z < 0 ? "left" : "right"}`;
      wheel.position.set(x, 0.49, z);
      root.add(wheel);
      wheels.push(wheel);
      const tire = mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 0.18, 12),
        rubber,
        [0, 0, 0],
        "tire",
        wheel,
      );
      tire.rotation.x = Math.PI / 2;
      const rim = mesh(
        new THREE.CylinderGeometry(0.175, 0.175, 0.015, 12),
        trim,
        [0, 0, Math.sign(z) * 0.097],
        "wheel-rim",
        wheel,
      );
      rim.rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        const spoke = box(
          [0.035, 0.27, 0.018],
          [0, 0, Math.sign(z) * 0.109],
          alloy,
          "wheel-spoke",
          wheel,
        );
        spoke.rotation.z = a;
      }
      const hub = mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.025, 8),
        cyan,
        [0, 0, Math.sign(z) * 0.12],
        "wheel-hub",
        wheel,
      );
      hub.rotation.x = Math.PI / 2;
    }
  box([0.055, 0.12, 0.94], [1.38, 0.51, 0], trim, "front-bumper");
  box([0.055, 0.12, 0.94], [-1.4, 0.51, 0], trim, "rear-bumper");
  for (const z of [-0.34, 0.34]) {
    box([0.025, 0.085, 0.25], [1.39, 0.67, z], headlight, "headlight");
    box([0.025, 0.075, 0.28], [-1.39, 0.67, z], red, "tail-light");
    box([0.03, 0.04, 0.015], [1.406, 0.67, z], trim, "headlight-divider");
    box([0.05, 0.2, 0.045], [-1.05, 0.92, z], trim, "spoiler-support");
  }
  box([0.23, 0.055, 1.25], [-1.08, 1.04, 0], blue, "rear-spoiler");
  box([0.025, 0.075, 0.22], [1.414, 0.51, 0], alloy, "front-plate");
  for (const z of [-0.19, 0, 0.19])
    box([0.3, 0.012, 0.035], [0.94, 0.807, z], trim, "hood-vent");
  root.userData = {
    version: 1,
    original: true,
    kind: "procedural-low-poly",
    collectibleId: "neon-pursuit",
  };
  let disposed = false;
  return {
    root,
    wheels,
    dispose() {
      if (disposed) return;
      disposed = true;
      const geometries = new Set<THREE.BufferGeometry>(),
        materials = new Set<THREE.Material>();
      root.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          geometries.add(object.geometry);
          for (const mat of Array.isArray(object.material)
            ? object.material
            : [object.material])
            materials.add(mat);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const mat of materials) mat.dispose();
      root.clear();
    },
  };
}
