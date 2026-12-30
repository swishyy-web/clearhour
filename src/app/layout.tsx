import type { Metadata, Viewport } from "next";
import { Archivo, Climate_Crisis } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
// Its letters melt along a YEAR axis from 1979 to 2050. Used for clock times only.
const crisis = Climate_Crisis({ variable: "--font-crisis", subsets: ["latin"], axes: ["YEAR"], weight: "variable" });

export const metadata: Metadata = {
  title: "ClearHour: find the safest hour to be outside",
  description:
    "ClearHour compares every hour of the day for heat and air pollution, then shows when outdoor work or play costs your body the least.",
};

export const viewport: Viewport = { themeColor: "#1c100a" };

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${archivo.variable} ${crisis.variable} antialiased`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
