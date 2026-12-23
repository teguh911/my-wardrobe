import { readPhoto } from "@/server/services/backup";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const photo = readPhoto((await params).id);
  if (!photo) return new Response("Foto tidak ditemukan", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
