import type { Metadata } from "next";
import "./globals.css";
import { APP_NAME, APP_TAGLINE } from "@/lib/site";

export const metadata: Metadata = {
  title: `${APP_NAME}: ${APP_TAGLINE.toLowerCase()}`,
  description: "A private, personal view of training, recovery, and health trends.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
