import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Stillroom",
    short_name: "Stillroom",
    description: "A quiet study room for your tasks, notes and focus.",
    start_url: "/",
    display: "standalone",
    background_color: "#e3dfe6",
    theme_color: "#e3dfe6",
    categories: ["productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "This week", url: "/week" },
      { name: "Focus", url: "/focus" },
    ],
  };
}
