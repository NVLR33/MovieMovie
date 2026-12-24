import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  EXPANSION_FIGURINE_IDS,
  createExpansionFigurine,
} from "../../src/lib/collection-expansion-figurines";
const required = {
  "last-take": ["slate", "open-clapper", "film-canister"],
  "midnight-screen": [
    "television-shell",
    "antenna",
    "vhs-cassette",
    "screen-bar",
  ],
  "star-courier": ["rocket-body", "rocket-fin", "porthole", "landing-strut"],
  "quiet-harbor": ["lantern", "lighthouse-band", "keeper-hut", "balcony-rail"],
  "sky-castle": ["floating-island", "main-tower", "side-tower", "arched-door"],
  "above-credits": ["balloon-panel", "suspension-rope", "basket", "suitcase"],
};
for (const id of EXPANSION_FIGURINE_IDS)
  test(`${id} has original finite low-poly volume, a distinct silhouette and idempotent cleanup`, () => {
    const figure = createExpansionFigurine(id);
    const bounds = new THREE.Box3().setFromObject(figure.root);
    const size = bounds.getSize(new THREE.Vector3());
    assert(size.x > 1.5 && size.x < 3.3);
    assert(size.y > 1.5 && size.y < 3.3);
    assert(size.z > 1.5 && size.z < 3.3);
    assert(bounds.min.y >= 0, "model stays above shared shadow floor");
    assert.equal(figure.root.userData.collectibleId, id);
    assert.equal(figure.root.userData.original, true);
    const geometries = new Set<THREE.BufferGeometry>(),
      materials = new Set<THREE.Material>();
    let meshes = 0,
      triangles = 0;
    figure.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      meshes++;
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
    assert(meshes >= 25 && meshes <= 65);
    assert(triangles > 400 && triangles <= 1800);
    for (const name of required[id])
      assert(figure.root.getObjectByName(name), `${id} missing ${name}`);
    if (id === "above-credits") {
      const center = new THREE.Vector3(0, 1.83, 0);
      figure.root.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || object.name !== "balloon-panel")
          return;
        const p = object.geometry.attributes.position;
        for (let i = 0; i < p.count; i += 3) {
          const a = new THREE.Vector3().fromBufferAttribute(p, i),
            b = new THREE.Vector3().fromBufferAttribute(p, i + 1),
            c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
          const normal = b.clone().sub(a).cross(c.clone().sub(a));
          const centroid = a
            .clone()
            .add(b)
            .add(c)
            .multiplyScalar(1 / 3)
            .sub(center);
          assert(
            normal.dot(centroid) > 0,
            "balloon panels face outward, not culled/inverted",
          );
        }
      });
    }
    let releasedGeometry = 0,
      releasedMaterials = 0;
    for (const geometry of geometries)
      geometry.addEventListener("dispose", () => releasedGeometry++);
    for (const material of materials)
      material.addEventListener("dispose", () => releasedMaterials++);
    figure.dispose();
    figure.dispose();
    assert.equal(releasedGeometry, geometries.size);
    assert.equal(releasedMaterials, materials.size);
    assert.equal(figure.root.children.length, 0);
  });
