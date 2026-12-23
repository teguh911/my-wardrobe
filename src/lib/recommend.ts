import { colorOf, isSingleUse, READY_STATUSES, slotOf, type Slot } from "./constants";
import { diffDays } from "./date";
import type { ItemView } from "./types";

export type Style = "santai" | "rapi" | "olahraga";
export const STYLES: { id: Style; label: string }[] = [
  { id: "santai", label: "Santai" },
  { id: "rapi", label: "Rapi" },
  { id: "olahraga", label: "Olahraga" },
];

const SMART_BOTTOMS = ["Chino", "Bahan", "Celana formal"];
/** Seberapa cocok satu item dengan gaya; 0 = jangan dipakai. */
function styleFit(i: ItemView, style: Style): number {
  const slot = slotOf(i);
  if (slot === "socks" || slot === "underwear") return 1;
  const sport = i.category === "olahraga";
  if (style === "olahraga") {
    if (sport) return 3;
    if (slot === "accessory") return 0;
    return i.category === "tshirt" || (slot === "bottom" && ["Jogger", "Santai"].includes(i.subcategory ?? "")) || i.category === "hoodie" ? 1 : 0;
  }
  if (sport) return 0;
  if (style === "rapi") {
    if (["formal", "kemeja"].includes(i.category)) return 3;
    if (i.category === "polo") return 2;
    if (i.category === "celana_panjang") return SMART_BOTTOMS.includes(i.subcategory ?? "") ? 3 : i.subcategory === "Jogger" ? 0 : 1;
    if (i.category === "sweater" || i.category === "jaket") return 1;
    return slot === "accessory" ? 1 : 0;
  }
  return i.category === "formal" ? 0 : i.category === "tshirt" || i.category === "polo" ? 3 : 2;
}

/** Netral cocok dengan apa pun; dua warna kuat yang berbeda saling bertabrakan. */
export function colorMatch(a: string, b: string): number {
  const x = colorOf(a);
  const y = colorOf(b);
  if (a === b) return x.neutral ? 0.7 : 0.35;
  if (x.neutral && y.neutral) return 1;
  if (x.neutral || y.neutral) return 0.95;
  return 0.1;
}

/** Hanya pakaian siap pakai yang belum mencapai batas pemakaian dan tidak rusak. */
export const isRecommendable = (i: ItemView) =>
  !i.archived_at && READY_STATUSES.includes(i.status) && i.wear_count < i.limit && i.condition !== "tidak_layak" && i.condition !== "perlu_diperbaiki" && i.open_repairs === 0;

function pick<T>(options: { value: T; weight: number }[], random: () => number): T | null {
  const total = options.reduce((s, o) => s + o.weight, 0);
  if (total <= 0) return null;
  let r = random() * total;
  for (const o of options) if ((r -= o.weight) < 0) return o.value;
  return options[options.length - 1].value;
}

export type Recommendation = { items: ItemView[] } | { missing: string };

export function recommendOutfit(all: ItemView[], opts: { style: Style; today: string; random?: () => number; exclude?: string[] }): Recommendation {
  const { style, today, random = Math.random, exclude = [] } = opts;
  const pool = all.filter((i) => isRecommendable(i) && styleFit(i, style) > 0);
  const inSlot = (s: Slot) => pool.filter((i) => slotOf(i) === s);
  // Yang lama tidak dipakai diutamakan; yang baru saja direkomendasikan dihindari.
  const base = (i: ItemView) => {
    const idle = i.last_worn ? Math.min(30, Math.max(0, diffDays(today, i.last_worn))) : 30;
    return styleFit(i, style) * (0.3 + idle / 30) * (exclude.includes(i.id) ? 0.05 : 1);
  };
  const combos: { value: ItemView[]; weight: number }[] = inSlot("full").map((i) => ({ value: [i], weight: base(i) ** 2 }));
  for (const top of inSlot("top")) {
    for (const bottom of inSlot("bottom")) {
      const formalClash = style === "rapi" && bottom.category === "celana_pendek";
      if (!formalClash) combos.push({ value: [top, bottom], weight: base(top) * base(bottom) * colorMatch(top.color, bottom.color) ** 2 });
    }
  }
  const core = pick(combos, random);
  if (!core) {
    const parts = [!inSlot("top").length && "atasan", !inSlot("bottom").length && "bawahan"].filter(Boolean).join(" dan ");
    return { missing: parts || "kombinasi" };
  }
  const items = [...core];
  const extra = (slot: Slot, chance: number) => {
    if (random() >= chance) return;
    const choice = pick(inSlot(slot).map((i) => ({ value: i, weight: base(i) * Math.min(...core.map((c) => (isSingleUse(i.category) ? 1 : colorMatch(c.color, i.color)))) })), random);
    if (choice) items.push(choice);
  };
  extra("outer", core.length === 1 ? 0.1 : style === "olahraga" ? 0.15 : 0.4);
  extra("underwear", 1);
  extra("socks", 1);
  extra("accessory", style === "olahraga" ? 0 : 0.4);
  return { items };
}
