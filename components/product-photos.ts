/**
 * Stand-in photos for the rainbow candy shell line.
 * Drop the real bag pictures in later with the same filenames:
 * public/products/original.png, public/products/berry.png, public/products/sour.png.
 * Sort order matches the three products: 1 Original, 2 Berry, 3 Sour.
 */
export type ProductPhoto = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

const WIDTH = 900;
const HEIGHT = 1200;

export const originalPhoto: ProductPhoto = {
  src: "/products/original.png",
  alt: "Placeholder for Original. Orange rim.",
  width: WIDTH,
  height: HEIGHT,
};

export const berryPhoto: ProductPhoto = {
  src: "/products/berry.png",
  alt: "Placeholder for Berry. Red rim.",
  width: WIDTH,
  height: HEIGHT,
};

export const sourPhoto: ProductPhoto = {
  src: "/products/sour.png",
  alt: "Placeholder for Sour. Lime rim.",
  width: WIDTH,
  height: HEIGHT,
};

const BY_SORT: Record<number, ProductPhoto> = {
  1: originalPhoto,
  2: berryPhoto,
  3: sourPhoto,
};

/** Unknown sort order keeps the card's no-photo layout. */
export function productPhotoForSort(sortOrder: number | null | undefined): ProductPhoto | null {
  if (typeof sortOrder !== "number") return null;
  return BY_SORT[sortOrder] ?? null;
}
