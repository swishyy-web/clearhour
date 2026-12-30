import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";

const heading = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin"],
});
const body = Figtree({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ClearHour: find the safest hour to be outside",
  description:
    "ClearHour compares every hour of the day for heat and air pollution, then shows when outdoor work or play costs your body the least.",
};

export const viewport: Viewport = { themeColor: "#10343a" };

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable} antialiased`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
