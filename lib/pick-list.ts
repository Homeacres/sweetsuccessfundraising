import { todayInEdmonton } from "@/lib/dates";
import { campaignCloseDate, cashCountsForProduction } from "@/lib/remittance-deadline";
import { flavourForSort } from "@/components/product-photos";
import { HOUSE_CANDY_NAME, customerCandyName, packingCandyLabel } from "@/lib/team-labels";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type PackLine = {
  orderId: string;
  cpId: string;
  playerFirst: string;
  playerLast: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string | null;
  orderedAt: string;
  candyName: string;
  bagCode: string;
  bags: number;
  mix: boolean;
  bundleLabel: string;
  productId: string;
};

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nested<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/** Paid lines for packing. The label is the team name with the house name in parentheses. */
export async function packLines(campaignId: string): Promise<PackLine[]> {
  const db = supabaseAdmin();
  const { data: campaign, error: campaignError } = await db.from("campaigns").select("end_date, product_names").eq("campaign_id", campaignId).maybeSingle();
  if (campaignError) throw campaignError;
  const deadline = campaignCloseDate(campaign?.end_date ?? null);
  const { data: productRows, error: productError } = await db.from("products").select("product_id, sort_order");
  if (productError) throw productError;
  const flavourByProduct = new Map((productRows ?? []).map((product) => [product.product_id, flavourForSort(product.sort_order)]));

  const lineSelect =
    "order_id, qty, product_id, from_mix_pack, bundle_offers(label), bag_types(code), orders!inner(campaign_id, buyer_name, buyer_email, buyer_phone, created_at, payment_status, payment_method, parent_remittances(paid_at)), campaign_participants!inner(cp_id, player_first_name, player_last_name)";
  let { data, error } = await db
    .from("order_lines")
    .select(lineSelect)
    .eq("orders.campaign_id", campaignId)
    .eq("orders.payment_status", "paid");
  if (error && /payment_method|parent_remittances|schema cache|does not exist/i.test(error.message)) {
    const legacy = await db
      .from("order_lines")
      .select("order_id, qty, product_id, from_mix_pack, bundle_offers(label), bag_types(code), orders!inner(campaign_id, buyer_name, buyer_email, buyer_phone, created_at, payment_status), campaign_participants!inner(cp_id, player_first_name, player_last_name)")
      .eq("orders.campaign_id", campaignId)
      .eq("orders.payment_status", "paid");
    data = legacy.data as typeof data;
    error = legacy.error;
  }
  if (error) throw error;

  return (data ?? []).flatMap((row) => {
    const order = nested(row.orders) as {
      buyer_name?: string;
      buyer_email?: string;
      buyer_phone?: string | null;
      created_at?: string;
      payment_method?: string | null;
      parent_remittances?: { paid_at?: string | null } | { paid_at?: string | null }[] | null;
    } | null;
    if (order && "payment_method" in order) {
      const paidAt = nested(order.parent_remittances)?.paid_at ?? null;
      const remittedOn = paidAt ? todayInEdmonton(new Date(paidAt)) : null;
      if (!cashCountsForProduction({
        paymentMethod: order.payment_method ?? null,
        paymentStatus: "paid",
        remittedOn,
        deadline,
      })) {
        return [];
      }
    }
    const person = nested(row.campaign_participants) as { cp_id?: string; player_first_name?: string; player_last_name?: string } | null;
    const bag = nested(row.bag_types) as { code?: string } | null;
    const flavour = flavourByProduct.get(row.product_id) ?? null;
    const teamName = customerCandyName(campaign?.product_names, row.product_id, flavour);
    const houseName = flavour ? HOUSE_CANDY_NAME[flavour] : "Freeze-dried candy";
    return {
      orderId: row.order_id,
      cpId: textOf(person?.cp_id),
      playerFirst: textOf(person?.player_first_name),
      playerLast: textOf(person?.player_last_name),
      buyerName: textOf(order?.buyer_name),
      buyerEmail: textOf(order?.buyer_email),
      buyerPhone: order?.buyer_phone ?? null,
      orderedAt: textOf(order?.created_at),
      candyName: packingCandyLabel(teamName, houseName),
      bagCode: textOf(bag?.code),
      bags: row.qty,
      mix: Boolean(row.from_mix_pack),
      bundleLabel: textOf(nested(row.bundle_offers as { label?: string } | { label?: string }[] | null)?.label),
      productId: row.product_id,
    };
  });
}
