export type MapView = { x: number; y: number; width: number; height: number };
export const WORLD_VIEW: MapView = { x: 0, y: 0, width: 960, height: 480 };
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
export function boundedMapView(view: MapView): MapView {
  const width = clamp(view.width, 60, 960),
    height = width / 2;
  return {
    x: clamp(view.x, 0, 960 - width),
    y: clamp(view.y, 0, 480 - height),
    width,
    height,
  };
}
/** Anchor stays under the cursor; explicit bounds avoid losing the world. */
export function zoomMapView(
  view: MapView,
  factor: number,
  anchorX = 0.5,
  anchorY = 0.5,
): MapView {
  const width = clamp(view.width * factor, 60, 960),
    height = width / 2;
  return boundedMapView({
    x: view.x + (view.width - width) * clamp(anchorX, 0, 1),
    y: view.y + (view.height - height) * clamp(anchorY, 0, 1),
    width,
    height,
  });
}
export function globeRotation(
  longitude: number,
  latitude: number,
  dx: number,
  dy: number,
  width: number,
): [number, number] {
  return [
    ((((longitude + (dx / Math.max(1, width)) * 240 + 180) % 360) + 360) %
      360) -
      180,
    clamp(latitude - (dy / Math.max(1, width)) * 180, -75, 75),
  ];
}
export function wheelZoomFactor(deltaY: number, deltaMode: number): number {
  const pixels = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 480 : 1);
  return Math.exp(clamp(pixels, -160, 160) * 0.0025);
}
