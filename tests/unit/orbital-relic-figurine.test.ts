import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createOrbitalRelicFigurine } from "../../src/lib/orbital-relic-figurine";

test("orbital relic is a bounded faceted instrument with three open volumetric rings", () => {
  const figure = createOrbitalRelicFigurine();
  const bounds = new THREE.Box3().setFromObject(figure.root);
  const size = bounds.getSize(new THREE.Vector3());
  assert(size.x > 2 && size.x < 3);
  assert(size.y > 2.5 && size.y < 3.2);
  assert(size.z > 1.5 && size.z < 3);
  assert(bounds.min.y >= 0);
  assert.equal(figure.root.userData.collectibleId, "orbital-relic");
  assert.equal(figure.root.userData.original, true);
  assert.equal(figure.root.userData.kind, "procedural-low-poly");
  assert.equal(figure.rings.length, 3);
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
    assert(!(object.geometry instanceof THREE.PlaneGeometry));
    for (const mat of Array.isArray(object.material)
      ? object.material
      : [object.material]) {
      materials.add(mat);
      assert(mat instanceof THREE.MeshStandardMaterial);
      assert.equal(mat.flatShading, true);
      assert.equal(mat.map, null);
      assert.equal(mat.transparent, false, "no expensive transparent shell");
    }
  });
  assert(meshes >= 40 && meshes <= 70);
  assert(triangles > 1000 && triangles <= 2500);
  for (const ring of figure.rings) {
    const band = ring.getObjectByName("orbital-ring") as THREE.Mesh;
    assert(band.geometry instanceof THREE.TorusGeometry);
    assert.equal(band.geometry.parameters.tubularSegments, 24);
    assert.equal(band.geometry.parameters.radialSegments, 4);
    assert(
      band.geometry.parameters.radius > band.geometry.parameters.tube * 10,
      "real open centre",
    );
    assert.equal(ring.position.y, 1.65);
  }
  assert.notDeepEqual(
    figure.rings[1].rotation.toArray(),
    figure.rings[2].rotation.toArray(),
  );
  assert.equal(parts.get("crystal-core"), 1);
  assert.equal(parts.get("cradle-fork"), 2);
  assert.equal(parts.get("orbit-node"), 3);
  assert.equal(parts.get("orbit-graduation"), 24);
  assert.equal(parts.get("compass-tick"), 8);
  const core = figure.root.getObjectByName("crystal-core") as THREE.Mesh;
  assert(core.geometry instanceof THREE.IcosahedronGeometry);
  assert.equal(core.geometry.parameters.detail, 1);
  let releasedGeometry = 0,
    releasedMaterial = 0;
  for (const geometry of geometries)
    geometry.addEventListener("dispose", () => releasedGeometry++);
  for (const mat of materials)
    mat.addEventListener("dispose", () => releasedMaterial++);
  figure.dispose();
  assert.equal(figure.root.children.length, 0);
  assert.equal(releasedGeometry, geometries.size);
  assert.equal(releasedMaterial, materials.size);
  figure.dispose();
  assert.equal(releasedGeometry, geometries.size);
  assert.equal(releasedMaterial, materials.size);
});
