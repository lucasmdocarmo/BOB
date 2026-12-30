// Imported before Excalidraw: it looks for its fonts under this path, and otherwise on a website. Copied from Owl.
declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}

window.EXCALIDRAW_ASSET_PATH = `${window.location.origin}/excalidraw/`;

// Xiaolai, the Chinese and Japanese handwriting font, is left out of the build. Excalidraw still adds its faces to the
// page's fonts, and then its missing files make the wait for a text's fonts fail, which leaves text measured with a
// stand-in font and cut short. Without Xiaolai among the page's fonts the name is simply passed over.
const addFont = document.fonts.add.bind(document.fonts);
document.fonts.add = (face: FontFace) => (face.family.replace(/["']/g, "") === "Xiaolai" ? document.fonts : addFont(face));

export {};
