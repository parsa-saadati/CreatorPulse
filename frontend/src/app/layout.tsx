import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "@fontsource-variable/vazirmatn";
import "react-day-picker/style.css";
import { LocaleProvider } from "@/lib/locale";
import "./globals.css";
import "./workspace.css";
import "./local-font.css";
import "./refinements.css";
import "./landing.css";

export const metadata: Metadata = {
  title: "CreatorPulse",
  description:
    "Manage video campaigns, review submissions and track creator earnings.",
};
export const viewport: Viewport = { themeColor: "#ffffff" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
