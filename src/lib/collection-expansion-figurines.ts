import * as THREE from "three";

export const EXPANSION_FIGURINE_IDS = [
  "last-take",
  "midnight-screen",
  "star-courier",
  "quiet-harbor",
  "sky-castle",
  "above-credits",
] as const;
export type ExpansionFigurineId = (typeof EXPANSION_FIGURINE_IDS)[number];

/** Local solid geometry only. Shared construction kit, six deliberately different silhouettes. */
function kit(id: ExpansionFigurineId) {
  const root = new THREE.Group();
  root.name = `moviemovie-low-poly-${id}`;
  root.userData = {
    original: true,
    kind: "procedural-low-poly",
    collectibleId: id,
    version: 1,
  };
  const materials = new Set<THREE.Material>();
  function mat(
    color: number,
    metalness = 0.15,
    roughness = 0.48,
    emissive?: number,
  ) {
    const value = new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      flatShading: true,
      ...(emissive === undefined ? {} : { emissive, emissiveIntensity: 0.6 }),
    });
    materials.add(value);
    return value;
  }
  const dark = mat(0x172235),
    gold = mat(0xe3b76a, 0.55, 0.36),
    cream = mat(0xf8dfaf),
    red = mat(0xa53548),
    teal = mat(0x2c7c86),
    blue = mat(0x234e79),
    silver = mat(0xa5bfcc, 0.6, 0.3),
    purple = mat(0x72549a),
    glow = mat(0x65dce8, 0.25, 0.3, 0x246a8a);
  const geometries = new Set<THREE.BufferGeometry>();
  function mesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: [number, number, number],
    name: string,
    parent: THREE.Object3D = root,
  ) {
    geometries.add(geometry);
    const object = new THREE.Mesh(geometry, material);
    object.name = name;
    object.position.set(...position);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  const box = (
    size: [number, number, number],
    p: [number, number, number],
    m: THREE.Material,
    name: string,
    parent: THREE.Object3D = root,
  ) => mesh(new THREE.BoxGeometry(...size), m, p, name, parent);
  const cyl = (
    r: number,
    h: number,
    p: [number, number, number],
    m: THREE.Material,
    name: string,
    n = 12,
    top = r,
  ) => mesh(new THREE.CylinderGeometry(top, r, h, n), m, p, name);
  const cone = (
    r: number,
    h: number,
    p: [number, number, number],
    m: THREE.Material,
    name: string,
    n = 8,
  ) => mesh(new THREE.ConeGeometry(r, h, n), m, p, name);
  const ring = (
    r: number,
    t: number,
    p: [number, number, number],
    m: THREE.Material,
    name: string,
    n = 16,
  ) => mesh(new THREE.TorusGeometry(r, t, 4, n), m, p, name);
  const gem = (
    r: number,
    p: [number, number, number],
    m: THREE.Material,
    name: string,
    detail = 0,
  ) => mesh(new THREE.IcosahedronGeometry(r, detail), m, p, name);
  function rod(
    a: [number, number, number],
    b: [number, number, number],
    r: number,
    m: THREE.Material,
    name: string,
  ) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b),
      delta = end.clone().sub(start);
    const object = cyl(
      r,
      delta.length(),
      start.add(end).multiplyScalar(0.5).toArray() as [number, number, number],
      m,
      name,
      8,
    );
    object.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      delta.normalize(),
    );
    return object;
  }
  function bevel(
    size: [number, number, number],
    p: [number, number, number],
    m: THREE.Material,
    name: string,
    parent: THREE.Object3D = root,
  ) {
    const [w, h, d] = size,
      r = Math.min(...size) / 4,
      x = w / 2 - r,
      y = h / 2 - r;
    const face = new THREE.Shape();
    face.moveTo(-x, -y);
    face.lineTo(x, -y);
    face.lineTo(x, y);
    face.lineTo(-x, y);
    face.closePath();
    const geometry = new THREE.ExtrudeGeometry(face, {
      depth: d - r * 2,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: r,
      bevelSize: r,
      bevelSegments: 1,
      curveSegments: 1,
    });
    geometry.translate(0, 0, -d / 2 + r);
    return mesh(geometry, m, p, name, parent);
  }
  function prism(
    points: [number, number][],
    depth: number,
    p: [number, number, number],
    m: THREE.Material,
    name: string,
  ) {
    const shape = new THREE.Shape(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
    );
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      steps: 1,
      bevelEnabled: false,
    });
    geometry.translate(0, 0, -depth / 2);
    return mesh(geometry, m, p, name);
  }
  function plaque(z = 0.96) {
    box([0.46, 0.07, 0.035], [0, 0.16, z], gold, "archive-plaque");
    for (const x of [-0.11, 0, 0.11])
      box([0.025, 0.035, 0.008], [x, 0.16, z + 0.022], dark, "archive-index");
  }
  function stage(m = dark, n = 8) {
    cyl(1.1, 0.16, [0, 0.1, 0], dark, "plinth", n);
    cyl(1.04, 0.035, [0, 0.197, 0], gold, "plinth-band", n);
    cyl(1, 0.045, [0, 0.237, 0], m, "plinth-top", n);
    plaque();
  }
  let disposed = false;
  const result = () => ({
    root,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      root.clear();
    },
  });
  return {
    root,
    mat,
    dark,
    gold,
    cream,
    red,
    teal,
    blue,
    silver,
    purple,
    glow,
    mesh,
    box,
    cyl,
    cone,
    ring,
    gem,
    rod,
    bevel,
    prism,
    stage,
    plaque,
    result,
  };
}
type Kit = ReturnType<typeof kit>;

function lastTake(k: Kit) {
  const { root, dark, gold, cream, silver, red, box, cyl, ring, bevel } = k;
  k.stage(dark, 12);
  for (const [x, z, y] of [
    [-0.35, -0.18, 0.33],
    [0.33, 0.12, 0.36],
  ] as const) {
    cyl(0.47, 0.14, [x, y, z], silver, "film-canister");
    cyl(0.43, 0.025, [x, y + 0.085, z], dark, "canister-lid");
    const lip = ring(0.4, 0.016, [x, y + 0.104, z], gold, "canister-rim");
    lip.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      box(
        [0.045, 0.013, 0.12],
        [x + Math.sin(a) * 0.23, y + 0.11, z + Math.cos(a) * 0.23],
        cream,
        "canister-index",
      ).rotation.y = a;
    }
  }
  const board = new THREE.Group();
  board.name = "clapperboard";
  board.position.set(0, 1.04, 0.04);
  board.rotation.y = -0.08;
  root.add(board);
  bevel([1.53, 0.92, 0.12], [0, 0, 0], dark, "slate", board);
  for (const [y, w] of [
    [0.24, 1.2],
    [0.04, 0.92],
    [-0.15, 1.2],
    [-0.31, 0.63],
  ] as const)
    box([w, 0.025, 0.012], [0, y, 0.071], cream, "slate-line", board);
  for (const x of [-0.48, -0.05, 0.38])
    box([0.02, 0.38, 0.012], [x, -0.14, 0.073], silver, "slate-column", board);
  const lid = new THREE.Group();
  lid.name = "open-clapper";
  lid.position.set(-0.74, 0.48, 0);
  lid.rotation.z = 0.25;
  board.add(lid);
  bevel([1.58, 0.17, 0.16], [0.74, 0, 0], cream, "clapper-arm", lid);
  for (let i = 0; i < 7; i++)
    box(
      [0.075, 0.16, 0.014],
      [0.12 + i * 0.2, 0, 0.088],
      dark,
      "clapper-stripe",
      lid,
    ).rotation.z = -0.35;
  box([0.13, 0.19, 0.19], [-0.7, 0.47, 0], gold, "hinge", board);
  const lamp = cyl(0.065, 0.07, [0.67, -0.25, 0.1], red, "record-lamp");
  lamp.rotation.x = Math.PI / 2;
  board.add(lamp);
  // Angular loose film: solid segments with bright perforation marks.
  for (let i = 0; i < 5; i++) {
    const x = -0.7 + i * 0.3,
      z = 0.57 + Math.sin(i * 0.9) * 0.12;
    box([0.31, 0.018, 0.12], [x, 0.3, z], dark, "loose-film").rotation.y =
      Math.cos(i * 0.9) * 0.25;
    box([0.025, 0.01, 0.025], [x, 0.315, z + 0.04], cream, "film-perforation");
  }
}
function midnightScreen(k: Kit) {
  const { dark, gold, cream, silver, teal, glow, box, cyl, rod, bevel } = k;
  bevel([2.1, 0.16, 1.75], [0, 0.1, 0], dark, "floor");
  const wood = k.mat(0x664637, 0, 0.7);
  for (let i = 0; i < 7; i++)
    box([0.25, 0.045, 1.55], [-0.87 + i * 0.29, 0.205, 0], wood, "floorboard");
  k.plaque(0.86);
  for (const x of [-0.58, 0.58])
    bevel([0.17, 0.2, 0.6], [x, 0.34, -0.1], dark, "tv-foot");
  bevel([1.65, 1.15, 0.75], [0, 1, -0.12], teal, "television-shell");
  bevel([1.15, 0.87, 0.045], [-0.16, 1.02, 0.27], dark, "screen-bezel");
  bevel([1.02, 0.73, 0.035], [-0.16, 1.02, 0.306], glow, "crt-screen");
  const colors = [0x9c9c79, 0x6b9a7c, 0x427783, 0x765b87, 0x975a72, 0x5a648c];
  for (let i = 0; i < 6; i++)
    box(
      [0.145, 0.62, 0.018],
      [-0.55 + i * 0.158, 1.04, 0.337],
      k.mat(colors[i], 0, 0.6),
      "screen-bar",
    );
  for (const y of [0.85, 1.28]) {
    const knob = cyl(0.09, 0.075, [0.62, y, 0.31], silver, "tv-knob");
    knob.rotation.x = Math.PI / 2;
    box([0.018, 0.1, 0.018], [0.62, y, 0.355], dark, "knob-pointer");
  }
  for (let i = 0; i < 4; i++)
    box(
      [0.18, 0.018, 0.018],
      [0.61, 0.65 + i * 0.045, 0.32],
      dark,
      "speaker-slot",
    );
  cyl(0.17, 0.07, [0, 1.61, -0.12], dark, "antenna-base");
  for (const x of [-0.66, 0.66]) {
    rod([0, 1.64, -0.12], [x, 2.22, -0.12], 0.018, silver, "antenna");
    k.gem(0.04, [x, 2.22, -0.12], cream, "antenna-tip");
  }
  bevel([1.0, 0.15, 0.47], [-0.18, 0.32, 0.53], dark, "vhs-cassette");
  for (const x of [-0.45, 0.09]) {
    cyl(0.1, 0.013, [x, 0.405, 0.53], silver, "cassette-spool");
    cyl(0.035, 0.02, [x, 0.419, 0.53], dark, "spool-hub");
  }
  box([0.26, 0.012, 0.25], [-0.18, 0.405, 0.53], cream, "cassette-label");
  for (let i = 0; i < 3; i++)
    box(
      [0.16, 0.008, 0.012],
      [-0.18, 0.416, 0.46 + i * 0.06],
      teal,
      "cassette-index",
    );
  box([0.045, 0.05, 0.035], [0.62, 0.56, 0.32], gold, "power-button");
}
function starCourier(k: Kit) {
  const {
    cream,
    red,
    dark,
    gold,
    silver,
    glow,
    cyl,
    cone,
    rod,
    ring,
    prism,
    box,
  } = k;
  k.stage(dark, 8);
  cyl(0.31, 1.15, [0, 1.39, 0], cream, "rocket-body", 8, 0.29);
  cyl(0.32, 0.12, [0, 1.79, 0], red, "rocket-band", 8);
  cone(0.3, 0.55, [0, 2.235, 0], red, "nose-cone");
  cyl(0.22, 0.18, [0, 0.76, 0], dark, "engine-nozzle", 8, 0.27);
  const fire = k.mat(0xf5b454, 0, 0.5, 0xb74d21);
  cone(0.22, 0.42, [0, 0.47, 0], fire, "exhaust").rotation.z = Math.PI;
  const window = cyl(0.12, 0.035, [0, 1.54, 0.315], glow, "porthole");
  window.rotation.x = Math.PI / 2;
  ring(0.14, 0.025, [0, 1.54, 0.34], gold, "porthole-ring", 12);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const fin = prism(
      [
        [0.26, 0.84],
        [0.66, 0.66],
        [0.57, 1.1],
        [0.26, 1.25],
      ],
      0.065,
      [0, 0, 0],
      red,
      "rocket-fin",
    );
    fin.rotation.y = a;
    rod(
      [Math.cos(a) * 0.29, 1.04, Math.sin(a) * 0.29],
      [Math.cos(a) * 0.64, 0.33, Math.sin(a) * 0.64],
      0.025,
      silver,
      "landing-strut",
    );
    box(
      [0.21, 0.045, 0.17],
      [Math.cos(a) * 0.64, 0.3, Math.sin(a) * 0.64],
      dark,
      "landing-foot",
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const mark = box(
      [0.09, 0.015, 0.17],
      [Math.sin(a) * 0.88, 0.27, Math.cos(a) * 0.88],
      i % 2 ? cream : red,
      "pad-mark",
    );
    mark.rotation.y = a;
  }
  for (const y of [1.06, 1.19])
    ring(0.314, 0.012, [0, y, 0], silver, "hull-seam", 16).rotation.x =
      Math.PI / 2;
}
function quietHarbor(k: Kit) {
  const { dark, blue, cream, red, gold, box, cyl, cone, ring, gem, bevel } = k;
  cyl(1.17, 0.14, [0, 0.1, 0], blue, "sea-plinth", 10);
  k.plaque(1.06);
  for (const [x, z, r] of [
    [0, 0, 0.69],
    [-0.65, 0.22, 0.4],
    [0.56, -0.24, 0.42],
    [0.4, 0.54, 0.3],
  ] as const) {
    const rock = gem(r, [x, 0.38, z], dark, "island-rock");
    rock.scale.y = 0.6;
  }
  for (let i = 0; i < 4; i++)
    box(
      [0.32, 0.025, 0.035],
      [-0.75 + i * 0.42, 0.19, 0.78],
      cream,
      "wave-crest",
    ).rotation.y = i % 2 ? 0.22 : -0.2;
  cyl(0.37, 0.22, [0, 0.46, -0.1], gold, "tower-foot", 8);
  for (let i = 0; i < 4; i++)
    cyl(
      0.34 - i * 0.035,
      0.32,
      [0, 0.72 + i * 0.32, -0.1],
      i % 2 ? red : cream,
      "lighthouse-band",
      8,
      0.305 - i * 0.035,
    );
  cyl(0.45, 0.07, [0, 1.9, -0.1], dark, "lantern-balcony", 8);
  cyl(
    0.23,
    0.34,
    [0, 2.1, -0.1],
    k.mat(0xffdf82, 0.15, 0.38, 0xc88725),
    "lantern",
    8,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    box(
      [0.025, 0.34, 0.025],
      [Math.sin(a) * 0.26, 2.1, -0.1 + Math.cos(a) * 0.26],
      gold,
      "lantern-post",
    );
    box(
      [0.025, 0.17, 0.025],
      [Math.sin(a) * 0.41, 2.02, -0.1 + Math.cos(a) * 0.41],
      cream,
      "balcony-post",
    );
  }
  ring(0.41, 0.018, [0, 2.105, -0.1], cream, "balcony-rail", 8).rotation.x =
    Math.PI / 2;
  cone(0.42, 0.31, [0, 2.42, -0.1], red, "lantern-roof");
  bevel([0.45, 0.32, 0.38], [-0.58, 0.56, 0.17], cream, "keeper-hut");
  k.prism(
    [
      [-0.28, 0],
      [0.28, 0],
      [0, 0.19],
    ],
    0.45,
    [-0.58, 0.73, 0.17],
    red,
    "hut-roof",
  );
  box([0.1, 0.2, 0.018], [-0.58, 0.52, 0.37], dark, "hut-door");
  for (let i = 0; i < 3; i++)
    box(
      [0.15, 0.04, 0.13],
      [-0.58 + i * 0.18, 0.36, 0.46],
      gold,
      "island-path",
    );
  box([0.11, 0.24, 0.02], [0, 0.64, 0.245], dark, "tower-door");
}
function skyCastle(k: Kit) {
  const { dark, cream, gold, purple, silver, box, cyl, cone, gem, bevel } = k;
  const rock = gem(1.05, [0, 0.5, 0], dark, "floating-island");
  rock.scale.set(1, 0.47, 0.85);
  cyl(0.88, 0.075, [0, 0.66, 0], purple, "island-cap", 6);
  cyl(0.36, 1.08, [0, 1.24, -0.15], cream, "main-tower", 6);
  cone(0.48, 0.62, [0, 2.09, -0.15], purple, "main-roof", 6);
  gem(0.065, [0, 2.45, -0.15], gold, "tower-finial");
  for (const x of [-0.59, 0.59]) {
    cyl(0.22, 0.61, [x, 1.0, 0.12], silver, "side-tower", 6);
    cone(0.32, 0.46, [x, 1.54, 0.12], purple, "turret-roof", 6);
    gem(0.05, [x, 1.82, 0.12], gold, "turret-finial");
    box([0.09, 0.18, 0.03], [x, 1.0, 0.32], dark, "turret-window");
  }
  bevel([1.15, 0.35, 0.22], [0, 0.99, 0.15], cream, "castle-wall");
  for (const x of [-0.46, -0.23, 0, 0.23, 0.46])
    box([0.12, 0.12, 0.24], [x, 1.22, 0.15], silver, "battlement");
  k.prism(
    [
      [-0.13, -0.18],
      [0.13, -0.18],
      [0.13, 0.08],
      [0.09, 0.16],
      [0, 0.2],
      [-0.09, 0.16],
      [-0.13, 0.08],
    ],
    0.035,
    [0, 0.93, 0.285],
    dark,
    "arched-door",
  );
  for (const y of [1.37, 1.62])
    box([0.11, 0.17, 0.025], [0, y, 0.17], dark, "tower-window");
  for (let i = 0; i < 4; i++)
    box([0.37, 0.045, 0.1], [0, 0.72, 0.4 + i * 0.13], gold, "bridge-plank");
  for (const x of [-0.23, 0.23])
    k.rod([x, 0.76, 0.39], [x, 0.76, 0.83], 0.018, dark, "bridge-rail");
  for (const [x, z] of [
    [-0.65, -0.4],
    [0.6, -0.38],
    [0.55, 0.56],
  ] as const)
    cone(0.13, 0.22, [x, 0.84, z], purple, "island-crystal", 5);
}
function aboveCredits(k: Kit) {
  const {
    root,
    dark,
    gold,
    cream,
    red,
    teal,
    blue,
    box,
    rod,
    cyl,
    gem,
    bevel,
  } = k;
  cyl(1.05, 0.13, [0, 0.1, 0], dark, "cloud-plinth", 10);
  k.plaque(0.96);
  for (const [x, z, r] of [
    [-0.5, 0, 0.48],
    [0.1, -0.2, 0.6],
    [0.6, 0.1, 0.4],
    [-0.05, 0.46, 0.4],
  ] as const) {
    const cloud = gem(r, [x, 0.27, z], blue, "cloud");
    cloud.scale.y = 0.4;
  }
  const colors = [red, gold, teal, red, gold, teal],
    centerY = 1.83,
    radius = 0.77;
  for (let panel = 0; panel < 6; panel++) {
    const vertices: number[] = [];
    const point = (lat: number, lon: number) => [
      radius * Math.sin(lat) * Math.cos(lon),
      centerY + radius * Math.cos(lat) * 1.1,
      radius * Math.sin(lat) * Math.sin(lon),
    ];
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 2; x++) {
        const a = point((y * Math.PI) / 8, ((panel * 2 + x) * Math.PI) / 6),
          b = point(((y + 1) * Math.PI) / 8, ((panel * 2 + x) * Math.PI) / 6),
          c = point(
            ((y + 1) * Math.PI) / 8,
            ((panel * 2 + x + 1) * Math.PI) / 6,
          ),
          d = point((y * Math.PI) / 8, ((panel * 2 + x + 1) * Math.PI) / 6);
        if (y !== 0) vertices.push(...a, ...d, ...b);
        if (y !== 7) vertices.push(...b, ...d, ...c);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3),
    );
    geometry.computeVertexNormals();
    k.mesh(geometry, colors[panel], [0, 0, 0], "balloon-panel", root);
  }
  cyl(0.14, 0.13, [0, 0.99, 0], dark, "envelope-neck", 8);
  const basket = k.mat(0x9c6c43, 0, 0.8);
  bevel([0.5, 0.32, 0.44], [0, 0.55, 0], basket, "basket");
  for (const y of [0.43, 0.52, 0.61, 0.69]) {
    box([0.52, 0.025, 0.025], [0, y, 0.23], gold, "basket-weave");
    box([0.52, 0.025, 0.025], [0, y, -0.23], gold, "basket-weave");
  }
  for (const x of [-0.23, 0.23])
    for (const z of [-0.2, 0.2])
      rod(
        [x, 0.7, z],
        [x * 1.3, 1.16, z * 1.3],
        0.014,
        cream,
        "suspension-rope",
      );
  for (const z of [-0.21, 0.21])
    for (const x of [-0.15, 0, 0.15])
      box([0.018, 0.24, 0.025], [x, 0.55, z], dark, "basket-stave");
  bevel([0.35, 0.36, 0.22], [0.58, 0.49, 0.32], gold, "suitcase");
  for (const x of [0.49, 0.67])
    box([0.025, 0.33, 0.025], [x, 0.49, 0.44], dark, "suitcase-strap");
  const handle = k.ring(
    0.07,
    0.014,
    [0.58, 0.71, 0.32],
    dark,
    "suitcase-handle",
    8,
  );
  handle.scale.y = 0.55;
}
const builders = {
  "last-take": lastTake,
  "midnight-screen": midnightScreen,
  "star-courier": starCourier,
  "quiet-harbor": quietHarbor,
  "sky-castle": skyCastle,
  "above-credits": aboveCredits,
};
export function createExpansionFigurine(id: ExpansionFigurineId) {
  const construction = kit(id);
  builders[id](construction);
  return construction.result();
}
