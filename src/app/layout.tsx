import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "ClearHour: find the safest hour to be outside",
  description:
    "ClearHour compares every hour of the day for heat and air pollution, then shows when outdoor work or play costs your body the least.",
};

export const viewport: Viewport = { themeColor: "#0a1226" };

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${archivo.variable} antialiased`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
