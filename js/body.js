import * as THREE from "three";

// The body is the silhouette shared by the top and bottom photos, extruded
// through the camera's height. The photos are transparent PNGs, so the outline
// is the alpha channel, not a guess about which gray pixels are studio wash.

const MIN_WIDTH_FRACTION = 0.56;

function imageAlpha(image) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, width, height).data;
  const alpha = new Uint8Array(width * height);
  for (let index = 0; index < alpha.length; index += 1) {
    alpha[index] = data[index * 4 + 3];
  }
  return { alpha, width, height };
}

// First and last opaque pixel on the row. Engraving and the shutter dial are
// holes in the middle of a row, so a contiguous run would notch the outline.
function outerSpan(alpha, width, y, x0, span) {
  let start = -1;
  let end = -1;
  const row = y * width;
  for (let x = 0; x < span; x += 1) {
    if (alpha[row + x0 + x] < 128) continue;
    if (start < 0) start = x;
    end = x;
  }
  return { start, end, length: start < 0 ? 0 : end - start };
}

// One { z, left, right } sample per kept row. left/right are normalized X
// (0 at -X, 1 at +X). Both source photos map image-right onto -X.
function outlineFor(image, rect, zOfV) {
  const { alpha, width } = imageAlpha(image);
  const [x0, y0, span, spanY] = rect;
  const samples = [];
  for (let py = y0; py < y0 + spanY; py += 2) {
    const run = outerSpan(alpha, width, py, x0, span);
    if (run.length < span * MIN_WIDTH_FRACTION) continue;
    const v = (py - y0) / spanY;
    // Cover the opaque pixels themselves, including a lug that reaches the frame.
    const leftU = run.start / span;
    const rightU = (run.end + 1) / span;
    samples.push({
      z: zOfV(v),
      left: 1 - leftU,
      right: 1 - rightU,
    });
  }
  samples.sort((a, b) => a.z - b.z);
  return samples;
}

function interpolate(samples, z) {
  if (z < samples[0].z || z > samples[samples.length - 1].z) return null;
  let high = 1;
  while (samples[high].z < z) high += 1;
  const low = samples[high - 1];
  const next = samples[high];
  const span = next.z - low.z || 1;
  const t = (z - low.z) / span;
  return {
    left: low.left + (next.left - low.left) * t,
    right: low.right + (next.right - low.right) * t,
  };
}

function smoothEdge(values) {
  const smoothed = values.slice();
  const radius = 2;
  for (let index = 0; index < values.length; index += 1) {
    let total = 0;
    let count = 0;
    for (let offset = -radius; offset <= radius; offset += 1) {
      const neighbor = index + offset;
      if (neighbor < 0 || neighbor >= values.length) continue;
      // Keep the rear-lip step. A jump this large is the plate, not a lug.
      if (Math.abs(values[neighbor] - values[index]) > 0.08) continue;
      total += values[neighbor];
      count += 1;
    }
    smoothed[index] = total / count;
  }
  return smoothed;
}

function sharedOutline(topImage, bottomImage, record) {
  // The plan view is the top photo, including the strap lugs. The bottom
  // plate is checked so a row that only exists on one photo cannot run away,
  // but the footprint stays the top silhouette: widening it to the bottom
  // plate would leave a detached wall around the top plate.
  const top = outlineFor(topImage, record.views.top.rect, (v) => 1 - v);
  const bottom = outlineFor(bottomImage, record.views.bottom.rect, (v) => v);
  const z0 = Math.max(top[0].z, bottom[0].z);
  const z1 = Math.min(top[top.length - 1].z, bottom[bottom.length - 1].z);
  const steps = 80;
  const samples = [];
  for (let step = 0; step <= steps; step += 1) {
    const z = z0 + ((z1 - z0) * step) / steps;
    const topEdge = interpolate(top, z);
    const bottomEdge = interpolate(bottom, z);
    if (!topEdge || !bottomEdge) continue;
    if (topEdge.left - topEdge.right < 0.2) continue;
    samples.push({ z, left: topEdge.left, right: topEdge.right });
  }
  const left = smoothEdge(samples.map((sample) => sample.left));
  const right = smoothEdge(samples.map((sample) => sample.right));
  return samples.map((sample, index) => ({
    z: sample.z,
    left: left[index],
    right: right[index],
  }));
}

function signedArea(points) {
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const next = points[(index + 1) % points.length];
    area += points[index].x * next.y - next.x * points[index].y;
  }
  return area;
}

export function buildBodyGeometry(record, topImage, bottomImage) {
  const width = record.model.width;
  const height = width * record.model.heightOverWidth;
  const depth = width * record.model.depthOverWidth;
  const outline = sharedOutline(topImage, bottomImage, record);

  const points = [];
  const toShape = (sample, side) => ({
    x: -width / 2 + sample[side] * width,
    // Shape Y is -worldZ so the later X rotation stands the footprint up.
    y: depth / 2 - sample.z * depth,
  });
  for (let index = 0; index < outline.length; index += 1) {
    points.push(toShape(outline[index], "right"));
  }
  for (let index = outline.length - 1; index >= 0; index -= 1) {
    points.push(toShape(outline[index], "left"));
  }
  if (signedArea(points) < 0) points.reverse();

  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    shape.lineTo(points[index].x, points[index].y);
  }
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Extrusion is centered, then turned so it becomes the body's height.
  geometry.translate(0, 0, -height / 2);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}
