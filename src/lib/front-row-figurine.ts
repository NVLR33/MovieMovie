import * as THREE from "three";

/** Original miniature cinema seat and notched ticket, all solid local geometry. */
export function createFrontRowFigurine() {
  const root = new THREE.Group();
  root.name = "moviemovie-low-poly-front-row";
  const material = (color: number, metalness = 0.05, roughness = 0.65) =>
    new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      flatShading: true,
    });
  const velvet = material(0x891e3d),
    highlight = material(0xb23753),
    seam = material(0x54192d),
    dark = material(0x1c2230, 0.3, 0.42),
    carpet = material(0x302536, 0, 0.9),
    gold = material(0xe3b76a, 0.55, 0.4),
    paper = material(0xffe4ab, 0, 0.8),
    ink = material(0x5a3826, 0, 0.8);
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
  function cushion(
    size: [number, number, number],
    position: [number, number, number],
    mat: THREE.Material,
    name: string,
    parent: THREE.Object3D = root,
  ) {
    const [width, height, depth] = size,
      radius = Math.min(...size) / 5;
    const x = width / 2 - radius,
      y = height / 2 - radius;
    const face = new THREE.Shape();
    face.moveTo(-x, -y);
    face.lineTo(x, -y);
    face.lineTo(x, y);
    face.lineTo(-x, y);
    face.closePath();
    const geometry = new THREE.ExtrudeGeometry(face, {
      depth: depth - radius * 2,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: radius,
      bevelSize: radius,
      bevelSegments: 1,
      curveSegments: 1,
    });
    geometry.translate(0, 0, -depth / 2 + radius);
    return mesh(geometry, mat, position, name, parent);
  }
  function cylinder(
    radius: number,
    height: number,
    position: [number, number, number],
    mat: THREE.Material,
    name: string,
  ) {
    return mesh(
      new THREE.CylinderGeometry(radius, radius, height, 12),
      mat,
      position,
      name,
    );
  }
  // A piece of stepped cinema floor, not another round collector pedestal.
  cushion([2.18, 0.16, 1.92], [0, 0.1, 0], dark, "cinema-floor");
  cushion([2.04, 0.045, 1.8], [0, 0.2, 0], carpet, "carpet-inlay");
  box([1.96, 0.12, 0.3], [0, 0.28, -0.69], carpet, "rear-step");
  for (const z of [0.73, 0.79])
    box([1.9, 0.012, 0.018], [0, 0.23, z], gold, "aisle-strip");
  for (const x of [-0.43, 0.43]) {
    cushion([0.25, 0.08, 0.58], [x, 0.28, 0], dark, "seat-foot");
    box([0.11, 0.42, 0.16], [x, 0.49, -0.05], dark, "seat-leg");
    cylinder(0.045, 0.022, [x, 0.333, 0.19], gold, "mount-bolt");
  }
  cushion([1.28, 0.16, 1.03], [0, 0.73, 0.025], dark, "seat-frame");
  cushion([1.12, 0.23, 0.94], [0, 0.9, 0.065], velvet, "seat-cushion");
  const back = new THREE.Group();
  back.name = "seat-back";
  back.position.set(0, 1.53, -0.38);
  back.rotation.x = -0.14;
  root.add(back);
  cushion([1.25, 1.22, 0.21], [0, 0, 0], dark, "back-shell", back);
  cushion([1.1, 1.12, 0.18], [0, 0.015, 0.14], velvet, "back-cushion", back);
  cushion([0.83, 0.22, 0.035], [0, 0.4, 0.245], highlight, "headrest", back);
  for (const x of [-0.34, 0, 0.34]) {
    cushion(
      [0.28, 0.58, 0.025],
      [x, -0.035, 0.24],
      highlight,
      "upholstery-panel",
      back,
    );
    box(
      [0.018, 0.52, 0.012],
      [x + 0.145, -0.035, 0.257],
      seam,
      "upholstery-seam",
      back,
    );
  }
  for (const x of [-0.73, 0.73]) {
    cushion([0.16, 0.5, 0.82], [x, 0.78, 0.005], dark, "arm-support");
    cushion([0.25, 0.15, 1.0], [x, 1.075, 0.035], velvet, "armrest");
    box(
      [0.018, 0.055, 0.65],
      [x + Math.sign(x) * 0.132, 0.94, 0.07],
      gold,
      "arm-inlay",
    );
  }
  const cupRing = mesh(
    new THREE.TorusGeometry(0.077, 0.014, 4, 12),
    gold,
    [0.73, 1.157, 0.32],
    "cup-holder-rim",
  );
  cupRing.rotation.x = Math.PI / 2;
  cylinder(0.063, 0.014, [0.73, 1.146, 0.32], dark, "cup-holder-well");
  // Ticket leans from the seat front to the back cushion. Both sides have thickness.
  const ticket = new THREE.Group();
  ticket.name = "first-ticket";
  ticket.position.set(0.06, 1.17, 0.23);
  ticket.rotation.set(-1.15, 0.12, -0.2);
  root.add(ticket);
  const outline: [number, number][] = [
    [-0.22, -0.4],
    [0.22, -0.4],
    [0.22, -0.22],
    [0.18, -0.18],
    [0.22, -0.14],
    [0.22, 0.4],
    [-0.22, 0.4],
    [-0.22, -0.14],
    [-0.18, -0.18],
    [-0.22, -0.22],
  ];
  const shape = new THREE.Shape(
    outline.map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const ticketGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    steps: 1,
    bevelEnabled: false,
  });
  ticketGeometry.translate(0, 0, -0.011);
  mesh(ticketGeometry, paper, [0, 0, 0], "notched-ticket", ticket);
  for (const x of [-0.15, -0.09, -0.03, 0.03, 0.09, 0.15])
    box(
      [0.025, 0.008, 0.004],
      [x, -0.18, 0.013],
      ink,
      "ticket-perforation",
      ticket,
    );
  for (const [y, width] of [
    [0.29, 0.28],
    [0.22, 0.2],
  ] as const)
    box([width, 0.02, 0.004], [0, y, 0.013], ink, "ticket-print", ticket);
  // Embossed 001 is mesh geometry; no fonts, canvas textures or network requests.
  for (const x of [-0.11, 0]) {
    box(
      [0.017, 0.1, 0.005],
      [x - 0.03, 0.035, 0.014],
      ink,
      "ticket-digit",
      ticket,
    );
    box(
      [0.017, 0.1, 0.005],
      [x + 0.03, 0.035, 0.014],
      ink,
      "ticket-digit",
      ticket,
    );
    for (const y of [-0.015, 0.085])
      box([0.075, 0.014, 0.005], [x, y, 0.014], ink, "ticket-digit", ticket);
  }
  box([0.018, 0.12, 0.005], [0.12, 0.035, 0.014], ink, "ticket-digit", ticket);
  box(
    [0.065, 0.014, 0.005],
    [0.12, -0.025, 0.014],
    ink,
    "ticket-digit",
    ticket,
  );
  for (let i = 0; i < 7; i++)
    box(
      [i % 2 ? 0.015 : 0.025, 0.07, 0.004],
      [-0.14 + i * 0.045, -0.3, 0.013],
      ink,
      "ticket-barcode",
      ticket,
    );
  box([0.4, 0.07, 0.035], [0, 0.15, 0.965], gold, "archive-plaque");
  for (const x of [-0.1, 0, 0.1])
    box([0.025, 0.035, 0.008], [x, 0.15, 0.99], dark, "archive-index");
  root.userData = {
    version: 1,
    original: true,
    kind: "procedural-low-poly",
    collectibleId: "first-ticket",
  };
  let disposed = false;
  return {
    root,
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
