export type ShippingMethod = "we_deliver" | "group_pickup" | "courier";
export type FulfillmentStep = "packing" | "shipped" | "delivered";

export type ShipFields = {
  method: ShippingMethod;
  carrier: string | null;
  tracking: string | null;
  costCents: number | null;
};

export type FulfillmentPatch = {
  from: "closed" | "packing" | "shipped";
  stamp: "packing_at" | "shipped_at" | "delivered_at";
  patch: Record<string, string | number | null>;
};

/** The only legal move is the single next step. */
export function nextFulfillmentStep(status: string): FulfillmentStep | null {
  if (status === "closed") return "packing";
  if (status === "packing") return "shipped";
  if (status === "shipped") return "delivered";
  return null;
}

export function parseShipForm(input: {
  method: string;
  carrier: string;
  tracking: string;
  cost: string;
}): { ok: true; fields: ShipFields } | { ok: false; error: "method" | "carrier" | "cost" } {
  const method = input.method.trim();
  if (method !== "we_deliver" && method !== "group_pickup" && method !== "courier") {
    return { ok: false, error: "method" };
  }
  const carrier = input.carrier.trim();
  const tracking = input.tracking.trim();
  if (method === "courier" && !carrier) return { ok: false, error: "carrier" };
  const cost = input.cost.trim();
  let costCents: number | null = null;
  if (cost) {
    if (!/^\d+(\.\d{1,2})?$/.test(cost)) return { ok: false, error: "cost" };
    costCents = Math.round(Number(cost) * 100);
    if (!Number.isSafeInteger(costCents) || costCents < 0) return { ok: false, error: "cost" };
  }
  return {
    ok: true,
    fields: {
      method,
      carrier: method === "courier" ? carrier : null,
      tracking: method === "courier" && tracking ? tracking : null,
      costCents,
    },
  };
}

/** Patch for one forward step. The caller must also require the stamp column to be null. */
export function fulfillmentPatch(step: FulfillmentStep, now: string, fields?: ShipFields): FulfillmentPatch | null {
  if (step === "packing") {
    return { from: "closed", stamp: "packing_at", patch: { status: "packing", packing_at: now } };
  }
  if (step === "delivered") {
    return { from: "shipped", stamp: "delivered_at", patch: { status: "delivered", delivered_at: now } };
  }
  if (!fields) return null;
  return {
    from: "packing",
    stamp: "shipped_at",
    patch: {
      status: "shipped",
      shipped_at: now,
      shipping_method: fields.method,
      shipping_carrier: fields.carrier,
      tracking_number: fields.tracking,
      shipping_cost_cents: fields.costCents,
    },
  };
}
