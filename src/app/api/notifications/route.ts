import { visibleAlerts } from "@/server/services/alerts";

export const dynamic = "force-dynamic";
export const GET = () => Response.json({ alerts: visibleAlerts() }, { headers: { "Cache-Control": "no-store" } });
