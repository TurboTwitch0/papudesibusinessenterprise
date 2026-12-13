import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: "OrbitTrucks | Fleet parts assistant",
  description:
    "Find parts that fit your truck, compare pickup stock, and see your fleet’s contribution before you confirm a demo order.",
  applicationName: "OrbitTrucks",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#141d2c" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <noscript>Turn on JavaScript to use the OrbitTrucks parts assistant.</noscript>
        {children}
      </body>
    </html>
  );
}
