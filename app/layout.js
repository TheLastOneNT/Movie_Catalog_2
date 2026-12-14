import "./globals.css";

export const metadata = {
  title: "Movie Catalog",
  description: "Семейный каталог фильмов, сериалов, мультфильмов и документального кино.",
  applicationName: "Movie Catalog",
  appleWebApp: {
    capable: true,
    title: "Movie Catalog",
    statusBarStyle: "black",
  },
  robots: {
    index: false,
    follow: false,
  },
  icons: {
    icon: [{ url: "/favicon-v4.png", type: "image/png", sizes: "64x64" }, { url: "/icon-v4-192.png", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0b10",
  colorScheme: "dark",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
