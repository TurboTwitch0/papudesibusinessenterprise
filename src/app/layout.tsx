import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: "OrbitTrucks | Fleet parts assistant",
  description:
    "Compare heavy-duty parts, check fitment and fleet coverage, and practice pickup, courier and approval workflows in a local simulation.",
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
