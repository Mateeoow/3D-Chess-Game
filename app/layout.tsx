import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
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
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
