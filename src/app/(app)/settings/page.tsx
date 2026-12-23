import type { Metadata } from "next";
import { getSettings } from "@/server/services/settings";
import { SettingsView } from "./view";

export const metadata: Metadata = { title: "Settings" };
export default function SettingsPage() {
  return <SettingsView s={getSettings()} />;
}
