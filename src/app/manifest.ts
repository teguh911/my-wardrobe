import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return { name: "My Wardrobe", short_name: "Wardrobe", start_url: "/", display: "standalone", background_color: "#f8f6f1", theme_color: "#f8f6f1", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
