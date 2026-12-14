export const dynamic = "force-static";

export default function manifest() {
  return {
    name: "Movie Catalog",
    short_name: "Movie Catalog",
    description: "Семейная коллекция кино",
    start_url: "/",
    scope: "/",
    id: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#0b0b10",
    theme_color: "#0b0b10",
    icons: [
      { src: "/icon-v3-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-v3-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-v3-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
