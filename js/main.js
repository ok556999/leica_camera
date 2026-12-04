import { cameras } from "./cameras.js";
import { parseIntro } from "./intro.js";
import { mountViewer, webglAvailable } from "./viewer.js";

const camera = cameras[0];

function renderIntro(intro) {
  const name = document.querySelector("[data-camera-name]");
  name.textContent = intro.name;
  const list = document.querySelector("[data-features]");
  list.replaceChildren();
  for (const line of intro.features) {
    const item = document.createElement("li");
    item.dataset.feature = "";
    item.textContent = line;
    list.appendChild(item);
  }
  document.querySelector("#camera-view").setAttribute(
    "aria-label",
    `${intro.name} 的可旋轉預覽`,
  );
}

function showFallback(intro) {
  const canvas = document.querySelector("#camera-view");
  const figure = document.querySelector("#fallback");
  const image = figure.querySelector("img");
  image.src = camera.photos.front;
  image.alt = `${intro.name} 正面照片`;
  canvas.hidden = true;
  figure.hidden = false;
  for (const hint of document.querySelectorAll(".hint-motion, .hint-still")) {
    hint.hidden = true;
  }
  document.querySelector(".hint-fallback").hidden = false;
  document.body.dataset.mode = "fallback";
  document.body.dataset.ready = "true";
}

function showIntroError() {
  const list = document.querySelector("[data-features]");
  list.replaceChildren();
  const item = document.createElement("li");
  item.textContent = "介紹文字載入失敗。";
  list.appendChild(item);
}

async function loadIntro() {
  const response = await fetch(camera.intro);
  if (!response.ok) throw new Error("intro fetch failed");
  return parseIntro(await response.text());
}

async function start() {
  let intro;
  try {
    intro = await loadIntro();
    renderIntro(intro);
  } catch {
    showIntroError();
    document.body.dataset.ready = "true";
    document.body.dataset.mode = "error";
    return;
  }

  if (!webglAvailable()) {
    showFallback(intro);
    return;
  }

  try {
    await mountViewer(document.querySelector("#camera-view"), camera);
    document.body.dataset.mode = "webgl";
    document.body.dataset.ready = "true";
  } catch {
    showFallback(intro);
  }
}

start();
