import * as THREE from "three";

/** Original faceted mesh sculpture: no remote models, textures, fonts or image planes. */
export function createProjectorFigurine() {
  const root = new THREE.Group();
  root.name = "moviemovie-low-poly-projector";
  const reels: THREE.Group[] = [];
  const material = (color: number, metalness = 0.05, roughness = 0.48) =>
    new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      flatShading: true,
    });
  const amber = material(0xdca247, 0.28, 0.46),
    cream = material(0xffe5aa),
    navy = material(0x213447, 0.15, 0.4),
    dark = material(0x0d1721, 0.2, 0.36),
    gold = material(0xf8d478, 0.52, 0.38),
    silver = material(0x91b2ba, 0.65, 0.24),
    pink = material(0xf17d69),
    lens = new THREE.MeshStandardMaterial({
      color: 0x6df6ec,
      emissive: 0x247e9a,
      emissiveIntensity: 0.5,
      metalness: 0.5,
      roughness: 0.25,
      flatShading: true,
    });
  function mesh(
    geometry: THREE.BufferGeometry,
    mat: THREE.Material,
    position: [number, number, number],
    parent: THREE.Object3D = root,
    name = "",
  ) {
    const object = new THREE.Mesh(geometry, mat);
    object.position.set(...position);
    object.castShadow = true;
    object.receiveShadow = true;
    object.name = name;
    parent.add(object);
    return object;
  }
  function box(
    size: [number, number, number],
    position: [number, number, number],
    mat: THREE.Material,
    radius = 0.06,
    parent: THREE.Object3D = root,
  ) {
    // One planar chamfer, not a subdivided rounded surface. Small fittings
    // are simple boxes; larger pieces retain readable light-catching edges.
    const [width, height, depth] = size;
    const bevel = Math.min(radius, Math.min(...size) / 3);
    let geometry: THREE.BufferGeometry;
    if (radius < 0.03) {
      geometry = new THREE.BoxGeometry(...size);
    } else {
      const x = width / 2 - bevel,
        y = height / 2 - bevel;
      const face = new THREE.Shape();
      face.moveTo(-x, -y);
      face.lineTo(x, -y);
      face.lineTo(x, y);
      face.lineTo(-x, y);
      face.closePath();
      geometry = new THREE.ExtrudeGeometry(face, {
        depth: depth - bevel * 2,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 1,
        curveSegments: 1,
      });
      geometry.translate(0, 0, -depth / 2 + bevel);
    }
    return mesh(geometry, mat, position, parent);
  }
  function cylinder(
    radius: number,
    height: number,
    position: [number, number, number],
    mat: THREE.Material,
    parent: THREE.Object3D = root,
  ) {
    return mesh(
      new THREE.CylinderGeometry(radius, radius, height, 12),
      mat,
      position,
      parent,
    );
  }
  // Low, weighty collector's plinth with three material bands and four rubber feet.
  cylinder(1.35, 0.14, [0, 0.09, 0], navy);
  cylinder(1.3, 0.035, [0, 0.18, 0], gold);
  cylinder(1.25, 0.04, [0, 0.218, 0], dark);
  for (const x of [-0.8, 0.8])
    for (const z of [-0.7, 0.7]) cylinder(0.1, 0.06, [x, 0.012, z], dark);
  box([0.7, 0.075, 0.3], [0, 0.255, 1.0], gold, 0.025);
  // Three raised ivory index marks on the front plaque, actual geometry, not a decal.
  for (let i = 0; i < 3; i++)
    box([0.05, 0.02, 0.12], [-0.12 + i * 0.12, 0.302, 1], cream, 0.008);
  box([0.78, 0.12, 0.62], [0, 0.3, 0], navy);
  box([0.2, 0.32, 0.23], [0, 0.5, 0], gold);
  box([1.35, 0.96, 0.7], [0, 1.13, 0], amber, 0.14);
  box([1.12, 0.72, 0.055], [-0.02, 1.15, 0.37], cream, 0.1);
  box([1.01, 0.62, 0.04], [-0.02, 1.15, -0.37], navy, 0.08);
  // Reel support arms and open, spoke-built reels; holes reveal the real scene behind.
  for (const x of [-0.47, 0.47]) {
    const support = box([0.13, 0.45, 0.14], [x * 0.8, 1.66, 0], navy, 0.03);
    support.rotation.z = x < 0 ? -0.3 : 0.3;
    const reel = new THREE.Group();
    reel.name = x < 0 ? "supply-reel" : "takeup-reel";
    reel.position.set(x, 1.98, 0.075);
    root.add(reel);
    reels.push(reel);
    for (const z of [-0.09, 0.09]) {
      mesh(new THREE.TorusGeometry(0.385, 0.045, 4, 12), gold, [0, 0, z], reel);
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI * 2) / 4,
          spoke = box(
            [0.09, 0.28, 0.035],
            [Math.sin(angle) * 0.2, Math.cos(angle) * 0.2, z],
            amber,
            0.025,
            reel,
          );
        spoke.rotation.z = -angle;
      }
    }
    const hub = cylinder(0.095, 0.25, [0, 0, 0], navy, reel);
    hub.rotation.x = Math.PI / 2;
    const cap = cylinder(0.045, 0.03, [0, 0, 0.145], silver, reel);
    cap.rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.32, 0.028, 4, 12), dark, [0, 0, 0], reel);
  }
  // Raised enamel seal and tactile controls on the operator side.
  const badge = cylinder(0.15, 0.045, [-0.27, 1.24, 0.415], navy);
  badge.rotation.x = Math.PI / 2;
  mesh(new THREE.TorusGeometry(0.12, 0.015, 4, 12), gold, [-0.27, 1.24, 0.443]);
  const triangle = mesh(
    new THREE.ConeGeometry(0.07, 0.12, 3),
    cream,
    [-0.26, 1.24, 0.46],
  );
  triangle.rotation.x = Math.PI / 2;
  triangle.rotation.z = -Math.PI / 2;
  for (let i = 0; i < 3; i++)
    box([0.24, 0.028, 0.02], [0.25, 1.32 - i * 0.08, 0.415], navy, 0.01);
  for (const [x, mat] of [
    [-0.3, pink],
    [0.28, lens],
  ] as const) {
    const knob = cylinder(0.065, 0.07, [x, 0.89, 0.43], mat);
    knob.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 3; i++)
    box([0.05, 0.33, 0.025], [-0.28 + i * 0.28, 1.15, -0.401], silver, 0.008);
  // Lens faces +X. Nested cylinders and rings form a real hollow-looking barrel.
  for (const [x, radius, length, mat] of [
    [0.74, 0.25, 0.2, navy],
    [0.9, 0.215, 0.2, silver],
    [1.035, 0.18, 0.1, dark],
  ] as const) {
    const tube = cylinder(radius, length, [x, 1.2, 0], mat);
    tube.rotation.z = Math.PI / 2;
  }
  const glass = cylinder(0.145, 0.025, [1.095, 1.2, 0], lens);
  glass.rotation.z = Math.PI / 2;
  glass.name = "glass-lens";
  const lensRing = mesh(
    new THREE.TorusGeometry(0.167, 0.018, 4, 12),
    gold,
    [1.11, 1.2, 0],
  );
  lensRing.rotation.y = Math.PI / 2;
  // Small sidecar clapperboard: playful asymmetry and a readable miniature silhouette.
  const clapper = new THREE.Group();
  clapper.position.set(-0.78, 0.42, 0.67);
  clapper.rotation.set(0, -0.17, -0.15);
  root.add(clapper);
  box([0.43, 0.32, 0.06], [0, 0, 0], navy, 0.025, clapper);
  const lid = box([0.46, 0.08, 0.08], [0, 0.23, 0], cream, 0.015, clapper);
  lid.rotation.z = 0.22;
  for (let i = 0; i < 3; i++) {
    const stripe = box(
      [0.035, 0.075, 0.005],
      [-0.13 + i * 0.12, 0.23, 0.044],
      navy,
      0.004,
      clapper,
    );
    stripe.rotation.z = -0.35;
  }
  for (let i = 0; i < 2; i++)
    box(
      [0.27, 0.015, 0.008],
      [0, 0.03 - i * 0.08, 0.037],
      cream,
      0.003,
      clapper,
    );
  root.userData = {
    version: 2,
    original: true,
    kind: "procedural-low-poly",
    collectibleId: "golden-projector",
  };
  let disposed = false;
  return {
    root,
    reels,
    lens,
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
