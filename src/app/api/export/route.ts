import { today } from "@/server/services/settings";
import { exportCsv, exportJson, type CsvKind } from "@/server/services/backup";

const CSV: Record<string, string> = { wear: "riwayat-pemakaian", laundry: "riwayat-cucian", closet: "daftar-pakaian" };

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const kind = q.get("type") ?? "";
  const file = (name: string, body: string, mime: string) =>
    new Response(body, { headers: { "Content-Type": `${mime}; charset=utf-8`, "Content-Disposition": `attachment; filename="my-wardrobe-${name}-${today()}.${mime === "text/csv" ? "csv" : "json"}"`, "Cache-Control": "no-store" } });
  if (kind === "json") return file("backup", exportJson(q.get("photos") !== "0"), "application/json");
  if (kind in CSV) return file(CSV[kind], exportCsv(kind as CsvKind), "text/csv");
  return Response.json({ error: "Jenis ekspor tidak dikenal." }, { status: 400 });
}
