import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildBodyGeometry } from "./body.js";

const POSES = {
  front: { dir: [0, 0, 1], up: [0, 1, 0] },
  rear: { dir: [0, 0, -1], up: [0, 1, 0] },
  top: { dir: [0, 1, 0], up: [0, 0, 1] },
  bottom: { dir: [0, -1, 0], up: [0, 0, -1] },
  right: { dir: [-1, 0, 0], up: [0, 1, 0] },
  left: { dir: [1, 0, 0], up: [0, 1, 0] },
};

const VIEW_KEYS = ["front", "rear", "top", "bottom", "right", "left"];

const VERTEX = `
varying vec3 vWorldPos;
varying vec3 vWorldNrm;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vWorldNrm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = `
varying vec3 vWorldPos;
varying vec3 vWorldNrm;
uniform vec3 uBoxMin;
uniform vec3 uBoxSize;
uniform float uSharpness;
uniform sampler2D mapFront;
uniform sampler2D mapRear;
uniform sampler2D mapTop;
uniform sampler2D mapBottom;
uniform sampler2D mapRight;
uniform sampler2D mapLeft;
uniform vec4 uFrontAxes;
uniform vec4 uRearAxes;
uniform vec4 uTopAxes;
uniform vec4 uBottomAxes;
uniform vec4 uRightAxes;
uniform vec4 uLeftAxes;
uniform vec4 uFrontRect;
uniform vec4 uRearRect;
uniform vec4 uTopRect;
uniform vec4 uBottomRect;
uniform vec4 uRightRect;
uniform vec4 uLeftRect;
uniform vec2 uFrontSize;
uniform vec2 uRearSize;
uniform vec2 uTopSize;
uniform vec2 uBottomSize;
uniform vec2 uRightSize;
uniform vec2 uLeftSize;

float axisCoord(vec3 n, float axis, float flip) {
  float value = axis < 0.5 ? n.x : (axis < 1.5 ? n.y : n.z);
  return flip > 0.5 ? 1.0 - value : value;
}

vec2 project(vec3 n, vec4 axes, vec4 rect, vec2 size) {
  float u = axisCoord(n, axes.x, axes.y);
  float v = axisCoord(n, axes.z, axes.w);
  vec2 pixel = rect.xy + vec2(u, v) * rect.zw;
  return clamp(vec2(pixel.x / size.x, 1.0 - pixel.y / size.y), 0.0, 1.0);
}

void main() {
  vec3 nrm = normalize(vWorldNrm);
  vec3 box = clamp((vWorldPos - uBoxMin) / uBoxSize, 0.0, 1.0);
  vec3 weight = pow(abs(nrm), vec3(uSharpness));
  weight /= weight.x + weight.y + weight.z;

  vec4 sFront = texture2D(mapFront, project(box, uFrontAxes, uFrontRect, uFrontSize));
  vec4 sRear = texture2D(mapRear, project(box, uRearAxes, uRearRect, uRearSize));
  vec4 sTop = texture2D(mapTop, project(box, uTopAxes, uTopRect, uTopSize));
  vec4 sBottom = texture2D(mapBottom, project(box, uBottomAxes, uBottomRect, uBottomSize));
  vec4 sRight = texture2D(mapRight, project(box, uRightAxes, uRightRect, uRightSize));
  vec4 sLeft = texture2D(mapLeft, project(box, uLeftAxes, uLeftRect, uLeftSize));

  vec4 sampleX = nrm.x >= 0.0 ? sLeft : sRight;
  vec4 sampleY = nrm.y >= 0.0 ? sTop : sBottom;
  vec4 sampleZ = nrm.z >= 0.0 ? sFront : sRear;

  float ax = sampleX.a >= 0.82 ? sampleX.a * weight.x : 0.0;
  float ay = sampleY.a >= 0.82 ? sampleY.a * weight.y : 0.0;
  float az = sampleZ.a >= 0.82 ? sampleZ.a * weight.z : 0.0;
  float sum = ax + ay + az;
  if (sum < 0.2) discard;
  vec3 color = (sampleX.rgb * ax + sampleY.rgb * ay + sampleZ.rgb * az) / sum;
  gl_FragColor = vec4(color, 1.0);
}
`;

function encodeAxis(spec) {
  const flip = spec.startsWith("-") ? 1 : 0;
  const axisName = spec.slice(-1);
  const axis = axisName === "x" ? 0 : axisName === "y" ? 1 : 2;
  return [axis, flip];
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`無法載入圖片 ${url}`));
    image.src = url;
  });
}

// Keep every opaque pixel, including the pale strap-lug highlights on the
// frame edge. Only the stored color of transparent texels is cleared, so
// filtering cannot bleed a hidden RGB value back in.
function prepareTexture(image) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const imageData = context.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] !== 0) continue;
    data[index] = 0;
    data[index + 1] = 0;
    data[index + 2] = 0;
  }
  // The side walls sit a pixel or two outside a photo's opaque edge. Copy the
  // nearest product pixel outward so that sliver stays the camera, not a hole.
  // Opaque pixels, including the pale strap lugs, are left unchanged.
  const source = new Uint8ClampedArray(data);
  const radius = 3;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      if (source[index + 3] !== 0) continue;
      let best = radius * radius + 1;
      let red = 0;
      let green = 0;
      let blue = 0;
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(height - 1, y + radius);
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      for (let ny = y0; ny <= y1; ny += 1) {
        for (let nx = x0; nx <= x1; nx += 1) {
          const neighbor = (ny * width + nx) * 4;
          if (source[neighbor + 3] === 0) continue;
          const distance = (nx - x) * (nx - x) + (ny - y) * (ny - y);
          if (distance >= best) continue;
          best = distance;
          red = source[neighbor];
          green = source[neighbor + 1];
          blue = source[neighbor + 2];
        }
      }
      if (best > radius * radius) continue;
      data[index] = red;
      data[index + 1] = green;
      data[index + 2] = blue;
      data[index + 3] = 255;
    }
  }
  context.putImageData(imageData, 0, 0);
  return canvas;
}

function makeTexture(canvas, renderer) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.premultiplyAlpha = false;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}

function buildUniforms(record, textures) {
  const uniforms = {
    uBoxMin: { value: new THREE.Vector3() },
    uBoxSize: { value: new THREE.Vector3() },
    uSharpness: { value: 28 },
  };
  const suffix = {
    front: "Front",
    rear: "Rear",
    top: "Top",
    bottom: "Bottom",
    right: "Right",
    left: "Left",
  };
  for (const key of VIEW_KEYS) {
    const name = suffix[key];
    const view = record.views[key];
    const [uAxis, uFlip] = encodeAxis(view.u);
    const [vAxis, vFlip] = encodeAxis(view.v);
    uniforms[`map${name}`] = { value: textures[key] };
    uniforms[`u${name}Axes`] = { value: new THREE.Vector4(uAxis, uFlip, vAxis, vFlip) };
    uniforms[`u${name}Rect`] = { value: new THREE.Vector4(...view.rect) };
    uniforms[`u${name}Size`] = {
      value: new THREE.Vector2(record.imageSize[0], record.imageSize[1]),
    };
  }
  return uniforms;
}

function buildCameraMesh(record, material, images) {
  const { model } = record;
  const width = model.width;
  const height = width * model.heightOverWidth;
  const depth = width * model.depthOverWidth;
  const lensLength = depth * model.lens.lengthRatio;
  const lensRadius = width * model.lens.radiusOverWidth;
  const lensX = (model.lens.u - 0.5) * width;
  const lensY = (model.lens.v - 0.5) * height;

  const group = new THREE.Group();
  const body = new THREE.Mesh(buildBodyGeometry(record, images.top, images.bottom), material);
  group.add(body);

  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(lensRadius, lensRadius, lensLength, 72, 1, false),
    material,
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.set(lensX, lensY, depth / 2 - lensLength / 2);
  group.add(lens);

  return {
    group,
    boxMin: new THREE.Vector3(-width / 2, -height / 2, -depth / 2),
    boxSize: new THREE.Vector3(width, height, depth),
    radius: 0.5 * Math.hypot(width, height, depth),
  };
}

export function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

export async function mountViewer(canvas, record) {
  if (!webglAvailable()) {
    throw new Error("WebGL unavailable");
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: "low-power",
  });
  if (!renderer.getContext()) {
    renderer.dispose();
    throw new Error("WebGL context failed");
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const clear = new THREE.Color();
  clear.setRGB(1, 1, 1, THREE.LinearSRGBColorSpace);
  renderer.setClearColor(clear, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.85;
  controls.zoomSpeed = 0.85;
  controls.autoRotateSpeed = 0.7;
  controls.minPolarAngle = 0.02;
  controls.maxPolarAngle = Math.PI - 0.02;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  controls.autoRotate = !reduceMotion;

  const stopAutoRotate = () => {
    controls.autoRotate = false;
  };
  canvas.addEventListener("pointerdown", stopAutoRotate, { once: true });
  canvas.addEventListener("wheel", stopAutoRotate, { once: true });

  const images = {};
  await Promise.all(
    VIEW_KEYS.map(async (key) => {
      images[key] = await loadImage(record.photos[key]);
    }),
  );
  const textures = {};
  for (const key of VIEW_KEYS) {
    textures[key] = makeTexture(prepareTexture(images[key]), renderer);
  }

  const uniforms = buildUniforms(record, textures);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.FrontSide,
  });
  const mesh = buildCameraMesh(record, material, images);
  scene.add(mesh.group);
  uniforms.uBoxMin.value.copy(mesh.boxMin);
  uniforms.uBoxSize.value.copy(mesh.boxSize);

  controls.minDistance = mesh.radius * 1.2;
  controls.maxDistance = mesh.radius * 6;

  const viewport = canvas.parentElement;
  const fitDistance = () => {
    const vertical = THREE.MathUtils.degToRad(camera.fov);
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
    const distance = Math.max(
      mesh.radius / Math.sin(vertical / 2),
      mesh.radius / Math.sin(horizontal / 2),
    );
    return distance * 1.08;
  };

  const placeInitial = () => {
    const direction = new THREE.Vector3(-0.42, 0.26, 0.88).normalize();
    camera.up.set(0, 1, 0);
    camera.position.copy(direction.multiplyScalar(fitDistance()));
    camera.lookAt(0, 0, 0);
    controls.target.set(0, 0, 0);
    controls.update();
  };

  const resize = () => {
    const rect = viewport.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, true);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  resize();
  placeInitial();
  const observer = new ResizeObserver(() => {
    resize();
  });
  observer.observe(viewport);

  let hold = false;
  let frame = 0;
  const animate = () => {
    frame = requestAnimationFrame(animate);
    if (!hold) controls.update();
    renderer.render(scene, camera);
  };
  animate();

  const api = {
    ready: true,
    mode: "webgl",
    snap(name) {
      const pose = POSES[name];
      if (!pose) throw new Error(`Unknown view ${name}`);
      hold = true;
      controls.autoRotate = false;
      camera.fov = 10;
      camera.updateProjectionMatrix();
      camera.up.set(pose.up[0], pose.up[1], pose.up[2]);
      camera.position
        .set(pose.dir[0], pose.dir[1], pose.dir[2])
        .normalize()
        .multiplyScalar(fitDistance());
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      renderer.render(scene, camera);
    },
    getAzimuth() {
      return controls.getAzimuthalAngle();
    },
    getPolar() {
      return controls.getPolarAngle();
    },
    getDistance() {
      return camera.position.distanceTo(controls.target);
    },
    isAutoRotate() {
      return controls.autoRotate === true;
    },
  };
  window.__viewer = api;

  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      window.__viewer = { ready: true, mode: "fallback", lost: true };
    },
    { once: true },
  );

  return api;
}
