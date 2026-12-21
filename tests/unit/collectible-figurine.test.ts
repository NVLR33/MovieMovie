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
  assert.equal(figure.root.userData.kind, "procedural-low-poly");
  let meshes = 0,
    triangles = 0;
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  figure.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    meshes++;
    const geometry = object.geometry as THREE.BufferGeometry;
    geometries.add(geometry);
    triangles +=
      (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    const coords = geometry.attributes.position.array;
    assert([...coords].every(Number.isFinite));
    for (const material of Array.isArray(object.material)
      ? object.material
      : [object.material]) {
      materials.add(material);
      assert(material instanceof THREE.MeshStandardMaterial);
      assert.equal(
        material.flatShading,
        true,
        "facets are part of the art style",
      );
      assert(
        !("map" in material) || !material.map,
        "no remote or image textures",
      );
    }
  });
  assert(meshes > 40 && meshes <= 70, "detail without excessive draw calls");
  assert(
    triangles > 1000 && triangles <= 3000,
    "low-poly sculpture budget (v1: 37678 triangles)",
  );
  for (const geometry of geometries) {
    if (geometry instanceof THREE.CylinderGeometry)
      assert.equal(
        geometry.parameters.radialSegments,
        geometry instanceof THREE.ConeGeometry ? 3 : 12,
      );
    if (geometry instanceof THREE.TorusGeometry) {
      assert.equal(geometry.parameters.radialSegments, 4);
      assert.equal(geometry.parameters.tubularSegments, 12);
    }
  }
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
  let released = 0,
    releasedGeometry = 0;
  for (const geometry of geometries)
    geometry.addEventListener("dispose", () => releasedGeometry++);
  for (const material of materials)
    material.addEventListener("dispose", () => released++);
  figure.dispose();
  assert.equal(released, materials.size);
  assert.equal(releasedGeometry, geometries.size);
  assert.equal(figure.root.children.length, 0);
  figure.dispose();
  assert.equal(released, materials.size, "idempotent GPU resource teardown");
  assert.equal(
    releasedGeometry,
    geometries.size,
    "idempotent geometry teardown",
  );
});
