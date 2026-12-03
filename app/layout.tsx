// app/layout.tsx
import type { Metadata } from "next";
import { Mitr, Lora, Nunito_Sans } from "next/font/google";
import "./globals.css";

const mitr = Mitr({
  subsets: ['latin'],
  weight: ['500'],
  variable: "--font-mitr"
});

const lora = Lora({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: "--font-lora"
});

const nunito = Nunito_Sans({
  subsets: ['latin'],
  variable: "--font-nunito"
});


export const metadata: Metadata = {
  title: "Q-trace",
  description: "Upload a QR code image to see where it leads and what security engines say about the link.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${mitr.variable} ${lora.variable} ${nunito.variable} font-sans h-full antialiased`}>
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600&display=swap"
        />
      </head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}