import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return { name: "My Wardrobe", short_name: "Wardrobe", start_url: "/", display: "standalone", background_color: "#f5f5f3", theme_color: "#f5f5f3", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
