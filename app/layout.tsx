import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { APP_HOST, APP_NAME, APP_TAGLINE } from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/theme";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

export const metadata: Metadata = {
  metadataBase: new URL(`https://${APP_HOST}`),
  title: `${APP_NAME}: ${APP_TAGLINE.toLowerCase()}`,
  description: "See how each day of training, sleep and recovery compares with your own normal. Try the demo, no account needed.",
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The script below sets data-theme before React starts, so the attribute may differ from the server's.
    <html lang="en" className={geist.variable} suppressHydrationWarning>
      <body className="font-sans">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
