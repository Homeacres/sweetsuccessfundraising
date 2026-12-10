/**
 * Original uses the freeze-dried rainbow candy photo from the old site.
 * Berry and Sour are sold out and have no photo.
 * Sort order matches the three products: 1 Original, 2 Berry, 3 Sour.
 */
export type ProductPhoto = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export const originalPhoto: ProductPhoto = {
  src: "/photos/fruit-chews.jpg",
  alt: "Original freeze-dried rainbow candy",
  width: 935,
  height: 1247,
};

export type FlavourBand = "original" | "berry" | "sour";

/** Berry (2) and Sour (3) are sold out. */
export function flavourSoldOut(sortOrder: number | null | undefined): boolean {
  return sortOrder === 2 || sortOrder === 3;
}

export function flavourForSort(sortOrder: number | null | undefined): FlavourBand | null {
  if (sortOrder === 1) return "original";
  if (sortOrder === 2) return "berry";
  if (sortOrder === 3) return "sour";
  return null;
}

/** Sold-out flavours and unknown sort orders keep the card's no-photo layout. */
export function productPhotoForSort(sortOrder: number | null | undefined): ProductPhoto | null {
  if (sortOrder === 1) return originalPhoto;
  return null;
}
