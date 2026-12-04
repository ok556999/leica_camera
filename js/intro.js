// Parse the attached introduce.md format. Feature lines are returned unchanged.
export function parseIntro(markdown) {
  const text = String(markdown).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  let name = "";
  const features = [];
  let inFeatures = false;

  for (const line of lines) {
    if (!inFeatures) {
      if (line.startsWith("Name:")) {
        name = line.slice("Name:".length).trimStart();
      } else if (line === "Key Features:") {
        inFeatures = true;
      }
    } else if (line !== "") {
      features.push(line);
    }
  }

  return { name, features };
}
