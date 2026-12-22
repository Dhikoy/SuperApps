/** Hitungan crop foto profil: bingkai persegi `view` px, foto digeser `offset` px dari tengah dan diperbesar `zoom`x. */
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

/** Skala tampil: zoom 1 = sisi pendek foto pas mengisi bingkai. */
export function cropScale(img: Size, view: number, zoom: number) {
  return (view / Math.min(img.width, img.height)) * zoom;
}

/** Batasi geseran supaya bingkai tidak pernah keluar dari foto. */
export function clampOffset(img: Size, view: number, zoom: number, offset: Point): Point {
  const scale = cropScale(img, view, zoom);
  const maxX = (img.width * scale - view) / 2;
  const maxY = (img.height * scale - view) / 2;
  return {
    x: Math.max(-maxX, Math.min(maxX, offset.x)),
    y: Math.max(-maxY, Math.min(maxY, offset.y)),
  };
}

/** Bagian foto asli (px) yang terlihat di bingkai. */
export function cropSource(img: Size, view: number, zoom: number, offset: Point) {
  const scale = cropScale(img, view, zoom);
  const side = view / scale;
  return { x: (img.width - side) / 2 - offset.x / scale, y: (img.height - side) / 2 - offset.y / scale, side };
}
