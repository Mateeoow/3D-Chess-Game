import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000",
  ),
  title: "Noble 3D Chess",
  description: "A polished, playable 3D chess experience.",
  openGraph: {
    title: "Noble 3D Chess",
    description: "A polished, playable 3D chess experience.",
    images: [{ url: "/og.png", width: 1680, height: 944, alt: "Noble 3D Chess" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Noble 3D Chess",
    description: "A polished, playable 3D chess experience.",
    images: ["/og.png"],
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
