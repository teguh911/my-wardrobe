import { revalidatePath } from "next/cache";
import { errorResponse, guardWrite } from "@/server/http";
import { importJson } from "@/server/services/backup";

export async function POST(request: Request) {
  const denied = await guardWrite(request);
  if (denied) return denied;
  try {
    const result = importJson(await request.text());
    revalidatePath("/", "layout");
    return Response.json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
