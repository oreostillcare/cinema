import type { Metadata } from "next";
import "./globals.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import { ProfileGate } from "@/components/profiles/ProfileGate";
import { BrowseNavigation } from "@/components/layout/BrowseNavigation";

export const metadata: Metadata = {
  title: "Cinema",
  description: "Your private movie, series and anime library.",
  icons: { icon: { url: "/favicon.png", type: "image/png" } },
};
export const viewport = { themeColor: "#090b12" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><head><link rel="preconnect" href="https://image.tmdb.org" /></head><body><a className="skip-link" href="#root">Skip to content</a><BrowseNavigation /><div id="root" tabIndex={-1}><ProfileGate>{children}</ProfileGate></div></body></html>;
}
