import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GarminIQ — Personal Health Analytics",
  description: "A private, personal view of training, recovery, and health trends.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
