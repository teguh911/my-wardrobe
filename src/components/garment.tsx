import { colorOf, slotOf } from "@/lib/constants";
import { cn, photoUrl } from "@/lib/format";

const TEE = "M17 8 7 13 4 22l7 2 2-4v21h22V20l2 4 7-2-3-9-10-5c-2 4-12 4-14 0Z";
const LONG = "M17 7 8 12 4 36l6 1 4-17v22h20V20l4 17 6-1-4-24-9-5-7 6Z";
const PANTS = "M14 5h20l4 38H27l-3-24-3 24H10Z";
const SHORTS = "M12 12h24l4 22H26l-2-11-2 11H8Z";

/** Siluet sederhana per jenis pakaian: bentuk utama + garis detail. */
function shape(category: string, subcategory: string | null): [string, string?] {
  const slot = slotOf({ category, subcategory });
  if (category === "polo") return [TEE, "M19 9l5 5 5-5M24 14v7"];
  if (category === "hoodie") return ["M16 9c0-7 16-7 16 0l8 4 4 23-6 1-4-16v21H14V21l-4 16-6-1 4-23Z", "M16 9c2 6 14 6 16 0M18 32h12l2 6H16Z"];
  if (category === "sweater") return ["M18 8 8 12 4 36l6 1 4-17v22h20V20l4 17 6-1-4-24-10-4c-2 3-10 3-12 0Z", "M14 38h20"];
  if (category === "jaket") return [LONG, "M24 13v29M17 28v6M31 28v6"];
  if (slot === "bottom") return category === "celana_pendek" ? [SHORTS, "M12 16h24"] : [PANTS, "M13.5 9h21"];
  if (slot === "underwear") return ["M8 15h32v6c-7 1-12 6-13 13h-6c-1-7-6-12-13-13Z", "M8 18h32"];
  if (slot === "socks") return ["M18 5h12v21l6 8c3 4 0 9-5 8-4-1-13-9-13-14Z", "M18 10h12"];
  if (slot === "accessory") {
    if (subcategory === "Topi") return ["M8 32c0-18 28-20 30-4l7 4c-1 4-9 2-15 1H8Z"];
    if (subcategory === "Sepatu") return ["M5 18c5 3 10 2 13-3l8 9c5 4 17 3 17 10v2H5Z", "M5 32h38"];
    if (subcategory === "Tas") return ["M9 18h30l3 23H6Z", "M17 22v-6c0-10 14-10 14 0v6"];
    if (subcategory === "Dasi") return ["M20 6h8l-2 7 5 21-7 8-7-8 5-21Z", "M22 13h4"];
    return ["M24 17 43 33c2 2 1 5-2 5H7c-3 0-4-3-2-5Z", "M24 17v-3c5-1 5-8 0-8-3 0-4 2-4 4"];
  }
  if (slot === "outer") return [LONG, "M24 13v29M17 7l7 14 7-14"];
  return category === "kemeja" || category === "tidur" || slot === "full" || category === "formal" ? [LONG, "M24 13v29M17 7l7 6 7-6"] : [TEE];
}

export function Garment({ category, subcategory = null, color, className }: { category: string; subcategory?: string | null; color: string | null; className?: string }) {
  const [body, detail] = shape(category, subcategory);
  const hex = color ? colorOf(color).hex : "var(--line-strong)";
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d={body} fill={hex} stroke="#7d7a72" strokeWidth="1" strokeLinejoin="round" />
      {detail && <path d={detail} fill="none" stroke="#8d8a82" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

type Pic = { photo_id: string | null; category: string; subcategory?: string | null; color: string | null };
/** Foto pakaian, atau siluet berwarna bila belum ada foto. */
export function ItemPhoto({ item, alt = "", className, dim }: { item: Pic; alt?: string; className?: string; dim?: boolean }) {
  return (
    <div className={cn("relative flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-muted", dim && "opacity-45", className)}>
      {item.photo_id ? (
        <img src={photoUrl(item.photo_id)} alt={alt} loading="lazy" className="absolute inset-0 size-full object-cover" />
      ) : (
        <Garment category={item.category} subcategory={item.subcategory} color={item.color} className="w-3/5" />
      )}
    </div>
  );
}
