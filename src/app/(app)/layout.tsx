import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { authEnabled } from "@/server/auth";
import { lastUndo } from "@/server/mutate";
import { visibleAlerts } from "@/server/services/alerts";
import { getSettings } from "@/server/services/settings";

export default function AppLayout({ children }: { children: ReactNode }) {
  const s = getSettings();
  return (
    <Shell alerts={visibleAlerts()} undo={lastUndo()} userName={s.user_name} photoId={s.photo_id} theme={s.theme} browserNotifications={s.browser_notifications} canLogout={authEnabled()}>
      {children}
    </Shell>
  );
}
