import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createFrontRowFigurine } from "../../src/lib/front-row-figurine";

test("front row is a bounded solid cinema seat with a separate detailed ticket", () => {
  const figure = createFrontRowFigurine();
  const bounds = new THREE.Box3().setFromObject(figure.root);
  const size = bounds.getSize(new THREE.Vector3());
  assert(size.x > 2 && size.x < 2.5);
  assert(size.y > 2 && size.y < 2.5);
  assert(size.z > 1.5 && size.z < 2.5);
  assert(bounds.min.y >= 0);
  assert.equal(figure.root.userData.collectibleId, "first-ticket");
  assert.equal(figure.root.userData.original, true);
  assert.equal(figure.root.userData.kind, "procedural-low-poly");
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
    }
  });
  assert(meshes >= 40 && meshes <= 70);
  assert(triangles > 1000 && triangles <= 1800);
  assert.equal(parts.get("seat-cushion"), 1);
  assert.equal(parts.get("back-cushion"), 1);
  assert.equal(parts.get("armrest"), 2);
  assert.equal(parts.get("seat-leg"), 2);
  assert.equal(parts.get("cup-holder-rim"), 1);
  assert.equal(parts.get("notched-ticket"), 1);
  assert.equal(parts.get("ticket-digit"), 10);
  assert.equal(parts.get("ticket-perforation"), 6);
  const ticket = figure.root.getObjectByName("notched-ticket") as THREE.Mesh;
  assert(ticket.geometry instanceof THREE.ExtrudeGeometry);
  assert(ticket.geometry.parameters.options.depth! > 0.02);
  assert(
    figure.root.getObjectByName("seat-back")!.rotation.x < 0,
    "backrest leans away from seat front",
  );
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
