// One record per camera. v1 ships a single body; add another object to this
// array (introduce.md, six photos, and a projection entry) to extend the viewer.
//
// Model space: +X is the photographer's left (red dot, as seen on the viewer's
// right in the front photo), +Y is up, +Z is the lens direction.
// Photo rects are the pixel bounds of the full camera in each 750×750 frame.
// u/v name an axis of that model space; a leading "-" flips it so the photo's
// left-to-right and top-to-bottom axes line up with the mesh.

export const cameras = [
  {
    id: "leica-q3-43",
    intro: "./content/cameras/leica-q3-43/introduce.md",
    photos: {
      front: "./assets/cameras/leica-q3-43/front.png",
      rear: "./assets/cameras/leica-q3-43/rear.png",
      top: "./assets/cameras/leica-q3-43/top.png",
      bottom: "./assets/cameras/leica-q3-43/bottom.png",
      right: "./assets/cameras/leica-q3-43/right.png",
      left: "./assets/cameras/leica-q3-43/left.png",
    },
    imageSize: [750, 750],
    // width is the reference edge. Height and depth keep each photo's aspect.
    // Rects are the opaque bounds of the transparent PNGs, including the
    // strap-lug pixels that touch the frame on front, rear, and right.
    model: {
      width: 1.3,
      heightOverWidth: 453 / 750,
      depthOverWidth: 526 / 731,
      lens: {
        // Outer barrel in the front photo, as a fraction of that photo's
        // opaque width, and where its center sits inside the front rect.
        radiusOverWidth: 200 / 750,
        lengthRatio: 0.78,
        u: 446 / 750,
        v: (388 - 147) / 453,
      },
    },
    views: {
      front: { rect: [0, 147, 750, 453], u: "+x", v: "-y" },
      rear: { rect: [0, 143, 750, 463], u: "-x", v: "-y" },
      top: { rect: [7, 121, 731, 526], u: "-x", v: "-z" },
      bottom: { rect: [2, 100, 745, 549], u: "-x", v: "+z" },
      right: { rect: [7, 52, 743, 641], u: "+z", v: "-y" },
      left: { rect: [1, 57, 748, 627], u: "-z", v: "-y" },
    },
  },
];
