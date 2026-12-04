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
      front: "./assets/cameras/leica-q3-43/front.jpg",
      rear: "./assets/cameras/leica-q3-43/rear.jpg",
      top: "./assets/cameras/leica-q3-43/top.jpg",
      bottom: "./assets/cameras/leica-q3-43/bottom.jpg",
      right: "./assets/cameras/leica-q3-43/right.jpg",
      left: "./assets/cameras/leica-q3-43/left.jpg",
    },
    imageSize: [750, 750],
    // width is the reference edge. Height and depth keep each photo's aspect.
    model: {
      width: 1.3,
      heightOverWidth: 447 / 702,
      depthOverWidth: 525 / 708,
      bodyDepthRatio: 0.42,
      cornerRadius: 0.02,
      lens: {
        // Outer barrel in the front photo, as a fraction of body width,
        // and where its center sits inside the front bounding rect.
        radiusOverWidth: 176 / 702,
        lengthRatio: 0.78,
        u: (436 - 25) / 702,
        v: 0.5,
      },
    },
    views: {
      front: { rect: [25, 151, 702, 447], u: "+x", v: "-y" },
      rear: { rect: [15, 145, 719, 459], u: "-x", v: "-y" },
      top: { rect: [22, 121, 708, 525], u: "-x", v: "-z" },
      bottom: { rect: [7, 101, 735, 548], u: "-x", v: "+z" },
      right: { rect: [8, 54, 741, 642], u: "+z", v: "-y" },
      left: { rect: [1, 57, 748, 630], u: "-z", v: "-y" },
    },
  },
];
