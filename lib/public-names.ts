/** Sport-themed name for a candy. Never the source brand in `products.name`. */
export function sportThemedName(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

export type PublicProduct = {
  productId: string;
  displayName: string | null;
  description: string | null;
};

/**
 * Customer catalog row. `name` (the source brand) is accepted so callers can
 * pass a products row and tests can prove it is dropped.
 */
export function publicCatalogProduct(
  product: { product_id: string; description: string | null; name?: string },
  themedName: string | null | undefined,
): PublicProduct {
  return {
    productId: product.product_id,
    displayName: sportThemedName(themedName),
    description: product.description,
  };
}

export function cartCandyLine(displayName: string | null, bagName: string, qty: number, fromMixPack: boolean): string {
  const prefix = displayName ? `${displayName} · ` : "";
  return `${prefix}${bagName} × ${qty}${fromMixPack ? " · mix pack" : ""}`;
}

export type StripeFlavourLine = {
  quantity: number;
  unitAmount: number;
  name: string;
  description: string;
};

/** One Stripe test-checkout line per flavour. The charged cents stay the same. */
export function stripeFlavourLines(input: {
  campaignName: string;
  rows: { productId: string; qty: number; cents: number; name: string | null }[];
}): StripeFlavourLine[] {
  const groups = new Map<string, { qty: number; cents: number; name: string | null }>();
  for (const row of input.rows) {
    const current = groups.get(row.productId) ?? { qty: 0, cents: 0, name: row.name };
    current.qty += row.qty;
    current.cents += row.cents;
    if (!current.name && row.name) current.name = row.name;
    groups.set(row.productId, current);
  }
  const lines: StripeFlavourLine[] = [];
  for (const group of groups.values()) {
    if (group.qty <= 0 || group.cents <= 0) continue;
    const even = group.cents % group.qty === 0;
    const bags = group.qty;
    lines.push({
      quantity: even ? group.qty : 1,
      unitAmount: even ? group.cents / group.qty : group.cents,
      name: sportThemedName(group.name) ?? "Freeze-dried candy",
      description: `${bags} bag${bags === 1 ? "" : "s"} for the ${input.campaignName} fundraiser. Bulk delivery to the organizer.`,
    });
  }
  return lines;
}

/** One Stripe Checkout line for the whole order. No per-candy name. */
export function stripeCheckoutProduct(input: { campaignName: string; totalBags: number }): { name: string; description: string } {
  const bags = input.totalBags;
  return {
    name: `${input.campaignName} fundraiser`,
    description: `${bags} freeze-dried candy bag${bags === 1 ? "" : "s"}. Bulk delivery to the team organizer.`,
  };
}

/** Receipt and receipt-email label. Missing theme stays generic. */
export function receiptCandyName(displayName: string | null | undefined): string {
  return sportThemedName(displayName) ?? "Freeze-dried candy";
}
