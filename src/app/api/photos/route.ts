import { errorResponse, guardWrite } from "@/server/http";
import { savePhoto } from "@/server/services/backup";

export async function POST(request: Request) {
  const denied = await guardWrite(request);
  if (denied) return denied;
  try {
    return Response.json({ id: savePhoto(Buffer.from(await request.arrayBuffer())) });
  } catch (e) {
    return errorResponse(e);
  }
}
