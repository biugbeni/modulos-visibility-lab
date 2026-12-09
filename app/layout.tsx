import type { Metadata } from "next";
import "./globals.css";
import "./trend.css";

export const metadata: Metadata = {
  title: "Modulos Visibility Lab",
  description: "AI governance brand visibility benchmark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
