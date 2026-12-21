import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createProjectorFigurine } from "../../src/lib/projector-figurine";

test("projector is original finite 3D mesh geometry, not textured image planes", () => {
  const figure = createProjectorFigurine(),
    bounds = new THREE.Box3().setFromObject(figure.root),
    size = bounds.getSize(new THREE.Vector3());
  assert(size.x > 2 && size.y > 2 && size.z > 2, "real volume along all axes");
  assert(
    size.x < 4 && size.y < 4 && size.z < 4,
    "fits collector camera bounds",
  );
  assert.equal(figure.reels.length, 2);
  assert.equal(figure.root.userData.original, true);
  let meshes = 0,
    triangles = 0;
  const materials = new Set<THREE.Material>();
  figure.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    meshes++;
    const geometry = object.geometry as THREE.BufferGeometry;
    triangles +=
      (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    const coords = geometry.attributes.position.array;
    assert([...coords].every(Number.isFinite));
    for (const material of Array.isArray(object.material)
      ? object.material
      : [object.material]) {
      materials.add(material);
      assert(
        !("map" in material) || !material.map,
        "no remote or image textures",
      );
    }
  });
  assert(meshes > 40 && meshes < 150);
  assert(triangles < 150000);
  for (const reel of figure.reels)
    assert.equal(
      reel.children.filter(
        (item) =>
          item instanceof THREE.Mesh &&
          item.geometry instanceof THREE.TorusGeometry,
      ).length,
      3,
    );
  assert(figure.root.getObjectByName("glass-lens"));
  let released = 0;
  for (const material of materials)
    material.addEventListener("dispose", () => released++);
  figure.dispose();
  assert.equal(released, materials.size);
  assert.equal(figure.root.children.length, 0);
  figure.dispose();
  assert.equal(released, materials.size, "idempotent GPU resource teardown");
});
