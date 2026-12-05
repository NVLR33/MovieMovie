import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_VIEW,
  boundedMapView,
  globeRotation,
  wheelZoomFactor,
  zoomMapView,
} from '../../src/lib/map-gestures';
test('map zoom anchors to pointer, clamps scale, preserves ratio and world bounds', () => {
  const center = zoomMapView(WORLD_VIEW, 0.5);
  assert.deepEqual(center, { x: 240, y: 120, width: 480, height: 240 });
  assert.deepEqual(zoomMapView(WORLD_VIEW, 0.5, 0, 0), {
    x: 0,
    y: 0,
    width: 480,
    height: 240,
  });
  assert.deepEqual(zoomMapView(center, 2), WORLD_VIEW);
  assert.equal(zoomMapView(center, 0.00001).width, 60);
  assert.deepEqual(
    boundedMapView({ x: -20, y: 1000, width: 2000, height: 20 }),
    WORLD_VIEW,
  );
  assert.deepEqual(boundedMapView({ x: 900, y: 450, width: 120, height: 60 }), {
    x: 840,
    y: 420,
    width: 120,
    height: 60,
  });
});
test('wheel normalizes pixels/lines/pages and limits large deltas', () => {
  assert(wheelZoomFactor(-100, 0) < 1);
  assert(wheelZoomFactor(100, 0) > 1);
  assert.equal(wheelZoomFactor(1, 1), wheelZoomFactor(16, 0));
  assert.equal(wheelZoomFactor(1, 2), wheelZoomFactor(10000, 0));
});
test('globe drag rotates in both axes, wraps longitude, and cannot flip over a pole', () => {
  assert.deepEqual(globeRotation(0, 0, 150, 0, 300), [120, 0]);
  assert.deepEqual(globeRotation(170, 0, 150, 10000, 300), [-70, -75]);
  assert.equal(globeRotation(-170, 0, -150, -10000, 300)[1], 75);
});
