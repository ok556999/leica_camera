// Turn the white studio background into transparency without eating engraving
// that is not connected to the image border.

const AXIS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function maskProduct(image, options = {}) {
  const threshold = options.threshold ?? 250;
  const fringe = options.fringe ?? 214;
  const passes = options.fringePasses ?? 3;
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

  const push = (index) => {
    if (background[index]) return;
    if (luminance(index) < threshold) return;
    background[index] = 1;
    queue[tail++] = index;
  };

  for (let x = 0; x < width; x += 1) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    push(y * width);
    push(y * width + width - 1);
  }

  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = (index - x) / width;
    for (const [dx, dy] of AXIS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      push(ny * width + nx);
    }
  }

  for (let pass = 0; pass < passes; pass += 1) {
    const grow = [];
    for (let index = 0; index < count; index += 1) {
      if (!background[index]) continue;
      const x = index % width;
      const y = (index - x) / width;
      for (const [dx, dy] of AXIS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (background[next]) continue;
        if (luminance(next) >= fringe) grow.push(next);
      }
    }
    for (const index of grow) background[index] = 1;
  }

  for (let index = 0; index < count; index += 1) {
    data[index * 4 + 3] = background[index] ? 0 : 255;
  }
  context.putImageData(imageData, 0, 0);
  return canvas;
}
