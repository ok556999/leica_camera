import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseIntro } from "../js/intro.js";

const source = fs.readFileSync(
  new URL("../content/cameras/leica-q3-43/introduce.md", import.meta.url),
  "utf8",
);

test("introduce.md parses the name and ten feature lines verbatim", () => {
  const intro = parseIntro(source);
  assert.equal(intro.name, "Leica Q3 43");
  assert.deepEqual(intro.features, [
    "60MP Full-Frame BSI CMOS Sensor",
    "APO-Summicron 43mm f/2 ASPH. Lens",
    "8K30, 4K60 & 4:2:2 10-Bit, FHD ProRes HQ",
    "Phase-Detection AF & Optical IS",
    "Triple Resolution Technology",
    "5.76m-Dot OLED Electronic Viewfinder",
    '3" 1.84m-Dot Tilting Touchscreen LCD',
    "ISO 50-100000, Up to 15-fps Shooting",
    "SD UHS-II Slot; USB-C and HDMI Ports",
    "IP52 Weather Sealing",
  ]);
  assert.equal(intro.features[6].charCodeAt(1), 0x22);
  assert.equal(intro.features.length, 10);
});
