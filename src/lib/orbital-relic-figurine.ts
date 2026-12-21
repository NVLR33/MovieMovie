import * as THREE from "three";

/** Original armillary miniature. Rings, crystal and compass are real local meshes. */
export function createOrbitalRelicFigurine() {
  const root = new THREE.Group();
  root.name = "moviemovie-low-poly-orbital-relic";
  const rings: THREE.Group[] = [];
  const material = (color: number, metalness = 0.35, roughness = 0.42) =>
    new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      flatShading: true,
    });
  const gold = material(0xe1bd79, 0.6, 0.36),
    paleGold = material(0xffdf9f, 0.48, 0.4),
    dark = material(0x172235, 0.35, 0.42),
    purple = material(0x5d437b, 0.3, 0.46),
    silver = material(0x99b5ce, 0.65, 0.32),
    crystal = new THREE.MeshStandardMaterial({
      color: 0x57ddeb,
      emissive: 0x155477,
      emissiveIntensity: 0.5,
      metalness: 0.3,
      roughness: 0.25,
      flatShading: true,
    }),
    violet = new THREE.MeshStandardMaterial({
      color: 0xbb8ee9,
      emissive: 0x512e7a,
      emissiveIntensity: 0.4,
      roughness: 0.4,
      flatShading: true,
    });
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
  function cylinder(
    top: number,
    bottom: number,
    height: number,
    position: [number, number, number],
    mat: THREE.Material,
    name: string,
    segments = 12,
    parent: THREE.Object3D = root,
  ) {
    return mesh(
      new THREE.CylinderGeometry(top, bottom, height, segments),
      mat,
      position,
      name,
      parent,
    );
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
  function rod(
    from: [number, number, number],
    to: [number, number, number],
    radius: number,
    mat: THREE.Material,
    name: string,
  ) {
    const a = new THREE.Vector3(...from),
      b = new THREE.Vector3(...to),
      delta = b.clone().sub(a);
    const object = cylinder(
      radius,
      radius,
      delta.length(),
      a.clone().add(b).multiplyScalar(0.5).toArray() as [
        number,
        number,
        number,
      ],
      mat,
      name,
      8,
    );
    object.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      delta.normalize(),
    );
    return object;
  }
  // Hexagonal observatory pedestal: a different silhouette from projector and road.
  cylinder(0.96, 1.0, 0.15, [0, 0.09, 0], dark, "hex-plinth", 6);
  cylinder(0.95, 0.97, 0.035, [0, 0.182, 0], gold, "plinth-inlay", 6);
  cylinder(0.8, 0.93, 0.12, [0, 0.26, 0], purple, "hex-step", 6);
  cylinder(0.77, 0.8, 0.035, [0, 0.337, 0], dark, "compass-bed", 12);
  const compass = mesh(
    new THREE.TorusGeometry(0.59, 0.018, 4, 24),
    gold,
    [0, 0.362, 0],
    "compass-ring",
  );
  compass.rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const tick = box(
      [i % 2 ? 0.025 : 0.045, 0.015, i % 2 ? 0.09 : 0.17],
      [Math.sin(angle) * 0.65, 0.37, Math.cos(angle) * 0.65],
      i % 2 ? silver : paleGold,
      "compass-tick",
    );
    tick.rotation.y = angle;
  }
  cylinder(0.14, 0.25, 0.21, [0, 0.46, 0], gold, "instrument-neck", 6);
  cylinder(0.29, 0.19, 0.065, [0, 0.59, 0], dark, "cradle-seat", 8);
  // Two fork supports hold the fixed outer meridian ring.
  rod([-0.14, 0.6, 0], [-0.82, 0.94, 0], 0.055, gold, "cradle-fork");
  rod([0.14, 0.6, 0], [0.82, 0.94, 0], 0.055, gold, "cradle-fork");
  for (const x of [-0.82, 0.82]) {
    const pin = cylinder(
      0.085,
      0.085,
      0.13,
      [x, 0.94, 0],
      silver,
      "cradle-pin",
      8,
    );
    pin.rotation.x = Math.PI / 2;
  }
  const centerY = 1.65;
  const layouts = [
    { radius: 1.08, tilt: [0, 0, 0] as const, mat: gold },
    { radius: 0.91, tilt: [0.65, 0.65, 0.42] as const, mat: silver },
    { radius: 0.72, tilt: [0.88, 0.05, -0.5] as const, mat: paleGold },
  ];
  for (const [index, layout] of layouts.entries()) {
    const ring = new THREE.Group();
    ring.name = `orbit-${index + 1}`;
    ring.position.y = centerY;
    ring.rotation.set(layout.tilt[0], layout.tilt[1], layout.tilt[2]);
    root.add(ring);
    rings.push(ring);
    mesh(
      new THREE.TorusGeometry(layout.radius, index === 2 ? 0.04 : 0.045, 4, 24),
      layout.mat,
      [0, 0, 0],
      "orbital-ring",
      ring,
    );
    // Raised graduations are individual solid marks, no texture atlas.
    for (let i = 0; i < (index === 0 ? 12 : 6); i++) {
      const angle = (i * Math.PI * 2) / (index === 0 ? 12 : 6);
      const tick = box(
        [0.028, index === 0 && i % 3 === 0 ? 0.11 : 0.065, 0.035],
        [
          Math.sin(angle) * layout.radius,
          Math.cos(angle) * layout.radius,
          0.036,
        ],
        index === 0 ? dark : gold,
        "orbit-graduation",
        ring,
      );
      tick.rotation.z = -angle;
    }
    const angle = [0.6, 3.7, 5.3][index];
    mesh(
      new THREE.OctahedronGeometry(index === 0 ? 0.09 : 0.075, 0),
      index === 1 ? violet : crystal,
      [Math.cos(angle) * layout.radius, Math.sin(angle) * layout.radius, 0],
      "orbit-node",
      ring,
    );
  }
  // Solid, faceted luminous centre. No transparency sorting, bloom or image plane.
  mesh(
    new THREE.IcosahedronGeometry(0.34, 1),
    crystal,
    [0, centerY, 0],
    "crystal-core",
  );
  const coreBand = mesh(
    new THREE.TorusGeometry(0.39, 0.022, 4, 12),
    gold,
    [0, centerY, 0],
    "core-equator",
  );
  coreBand.rotation.x = 0.8;
  rod(
    [0, centerY - 0.48, 0],
    [0, centerY - 0.33, 0],
    0.025,
    silver,
    "core-axis",
  );
  rod(
    [0, centerY + 0.33, 0],
    [0, centerY + 0.48, 0],
    0.025,
    silver,
    "core-axis",
  );
  for (const y of [centerY - 0.5, centerY + 0.5])
    mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      paleGold,
      [0, y, 0],
      "axis-tip",
    );
  box([0.38, 0.08, 0.04], [0, 0.21, 0.82], gold, "archive-plaque");
  for (const x of [-0.08, 0, 0.08])
    box([0.02, 0.04, 0.01], [x, 0.21, 0.847], dark, "archive-index");
  root.userData = {
    version: 1,
    original: true,
    kind: "procedural-low-poly",
    collectibleId: "orbital-relic",
  };
  let disposed = false;
  return {
    root,
    rings,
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
