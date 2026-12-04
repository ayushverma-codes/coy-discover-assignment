import type { Metadata } from "next";

import { TabNavigation } from "@/shared/components/tab-navigation";

import "./globals.css";

export const metadata: Metadata = {
  title: "Coy — Discover",
  description: "Discover new people. Match only when it's mutual.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <main className="app-content">
            {children}
          </main>

          <TabNavigation />
        </div>
      </body>
    </html>
  );
}
