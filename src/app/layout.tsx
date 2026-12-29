import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mingleo — Good company, on your terms",
  description: "Meet thoughtful people, share a conversation, and make a little more room for connection.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
