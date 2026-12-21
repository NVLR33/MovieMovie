import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { CINEMA_COLLECTIBLES } from "../../src/lib/cinema-collectibles";
import * as THREE from "three";
import { createNeonCoupeFigurine } from "../../src/lib/neon-coupe-figurine";
import {
  COLLECTIBLE_FIGURINES,
  figurineFor,
  hasFigurine,
} from "../../src/lib/collectible-figurines";

test("neon coupe is a detailed but bounded solid low-poly sculpture", () => {
  const figure = createNeonCoupeFigurine();
  const bounds = new THREE.Box3().setFromObject(figure.root);
  const size = bounds.getSize(new THREE.Vector3());
  assert(size.x > 3 && size.x < 3.5);
  assert(size.y > 1 && size.y < 1.5);
  assert(size.z > 1.5 && size.z < 2.1);
  assert(bounds.min.y >= 0, "plinth stays above the common shadow floor");
  assert.equal(figure.root.userData.collectibleId, "neon-pursuit");
  assert.equal(figure.root.userData.original, true);
  assert.equal(figure.root.userData.kind, "procedural-low-poly");
  assert.equal(figure.wheels.length, 4);
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const parts = new Map<string, number>();
  let meshes = 0,
    triangles = 0;
  figure.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    meshes++;
    parts.set(object.name, (parts.get(object.name) || 0) + 1);
    geometries.add(object.geometry);
    triangles +=
      (object.geometry.index?.count ??
        object.geometry.attributes.position.count) / 3;
    assert(
      [...object.geometry.attributes.position.array].every(Number.isFinite),
    );
    assert(
      !(object.geometry instanceof THREE.PlaneGeometry),
      "not an image on a plane",
    );
    for (const material of Array.isArray(object.material)
      ? object.material
      : [object.material]) {
      materials.add(material);
      assert(material instanceof THREE.MeshStandardMaterial);
      assert.equal(material.flatShading, true);
      assert.equal(material.map, null, "no image or remote texture");
    }
  });
  assert(meshes >= 50 && meshes <= 85);
  assert(triangles > 1000 && triangles <= 2000);
  assert.equal(parts.get("tire"), 4);
  assert.equal(parts.get("wheel-hub"), 4);
  assert.equal(parts.get("headlight"), 2);
  assert.equal(parts.get("tail-light"), 2);
  assert.equal(parts.get("rear-spoiler"), 1);
  assert.equal(parts.get("wet-road"), 1);
  const cabin = figure.root.getObjectByName("glass-cabin") as THREE.Mesh;
  assert(cabin.geometry instanceof THREE.ExtrudeGeometry);
  assert(
    cabin.geometry.parameters.options.depth! > 0.8,
    "actual volumetric cabin",
  );
  let releasedGeometry = 0,
    releasedMaterial = 0;
  for (const geometry of geometries)
    geometry.addEventListener("dispose", () => releasedGeometry++);
  for (const material of materials)
    material.addEventListener("dispose", () => releasedMaterial++);
  figure.dispose();
  assert.equal(releasedGeometry, geometries.size);
  assert.equal(releasedMaterial, materials.size);
  assert.equal(figure.root.children.length, 0);
  figure.dispose();
  assert.equal(releasedGeometry, geometries.size);
  assert.equal(releasedMaterial, materials.size);
});

test("all four real figurines have lightweight metadata and transparent previews", async () => {
  assert.deepEqual(
    Object.keys(COLLECTIBLE_FIGURINES).sort(),
    CINEMA_COLLECTIBLES.map((card) => card.id).sort(),
  );
  assert(hasFigurine("neon-pursuit"));
  assert.equal(figurineFor("neon-pursuit")?.key, "neon-coupe");
  for (const id of ["toString", "__proto__", "unknown"]) {
    assert.equal(hasFigurine(id), false);
    assert.equal(figurineFor(id), null);
  }
  const keys = new Set<string>();
  for (const figure of Object.values(COLLECTIBLE_FIGURINES)) {
    assert(!keys.has(figure.key));
    keys.add(figure.key);
    const bytes = readFileSync(`public${figure.preview}`);
    assert(bytes.length < 50000, "small header asset, not a live GPU scene");
    const image = await sharp(bytes).metadata();
    assert.equal(image.width, 400);
    assert.equal(image.height, 400);
    assert.equal(image.hasAlpha, true);
  }
  const source = readFileSync("src/lib/collectible-figurines.ts", "utf8");
  assert(
    !/^import\s/m.test(source),
    "album/header metadata cannot pull the renderer/model bundle",
  );
});
