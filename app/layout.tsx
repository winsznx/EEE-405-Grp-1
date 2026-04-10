import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SmartRoom — IoT Dashboard",
  description: "EEE 405 Smart Room Automation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-bg text-text-primary">
        {children}
      </body>
    </html>
  );
}
