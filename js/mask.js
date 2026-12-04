// Remove the white studio background, including the pale corner fill around the
// rounded body. Engraving stays: it is either darker or more colorful, and it
// is not connected to the image border through pale gray pixels.

const NEIGHBORS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function maskProduct(image) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const imageData = context.getImageData(0, 0, width, height);
  const data = imageData.data;
  const count = width * height;
  const background = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;

  const luminance = (index) => {
    const offset = index * 4;
    return (data[offset] + data[offset + 1] + data[offset + 2]) / 3;
  };

  const spread = (index) => {
    const offset = index * 4;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    return Math.max(red, green, blue) - Math.min(red, green, blue);
  };

  const pushWhite = (index) => {
    if (background[index] || luminance(index) < 246) return;
    background[index] = 1;
    queue[tail] = index;
    tail += 1;
  };

  for (let x = 0; x < width; x += 1) {
    pushWhite(x);
    pushWhite((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    pushWhite(y * width);
    pushWhite(y * width + (width - 1));
  }

  while (head < tail) {
    const index = queue[head];
    head += 1;
    const x = index % width;
    const y = (index - x) / width;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      pushWhite(ny * width + nx);
    }
  }

  // Only the bright studio wash, and only a few pixels in from the white.
  // The body silhouette is built from darker pixels than this, so the flood
  // must not eat the gray lip or the edge of the base plate.
  const distance = new Uint16Array(count);
  const grow = new Int32Array(count);
  let growHead = 0;
  let growTail = 0;
  for (let index = 0; index < count; index += 1) {
    if (!background[index]) continue;
    grow[growTail] = index;
    growTail += 1;
  }
  const maxDistance = 8;
  while (growHead < growTail) {
    const index = grow[growHead];
    growHead += 1;
    const dist = distance[index];
    if (dist >= maxDistance) continue;
    const x = index % width;
    const y = (index - x) / width;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const neighbor = ny * width + nx;
      if (background[neighbor]) continue;
      if (luminance(neighbor) < 186 || spread(neighbor) > 18) continue;
      background[neighbor] = 1;
      distance[neighbor] = dist + 1;
      grow[growTail] = neighbor;
      growTail += 1;
    }
  }

  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    if (!background[index]) {
      data[offset + 3] = 255;
      continue;
    }
    // Drop the stored white so texture filtering cannot bleed it back in.
    data[offset] = 0;
    data[offset + 1] = 0;
    data[offset + 2] = 0;
    data[offset + 3] = 0;
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}
