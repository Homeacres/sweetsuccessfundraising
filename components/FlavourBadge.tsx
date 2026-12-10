import Image from "next/image";
import type { FlavourBand, ProductPhoto } from "@/components/product-photos";

export type { FlavourBand };

/** Circle with the flavour's coloured band. Sold-out flavours have no photo. */
export function FlavourBadge({
  flavour,
  photo = null,
  soldOut = false,
  priority = false,
}: {
  flavour: FlavourBand;
  photo?: ProductPhoto | null;
  soldOut?: boolean;
  priority?: boolean;
}) {
  return (
    <div className={`flavour-badge flavour-${flavour}`}>
      {photo && !soldOut ? (
        <Image src={photo.src} alt={photo.alt} fill sizes="200px" priority={priority} />
      ) : (
        <span className="flavour-sold-out">Sold out</span>
      )}
    </div>
  );
}
