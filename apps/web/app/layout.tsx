import type { Metadata } from "next";
import "./globals.css";
import { PwaProvider } from "@/components/pwa-provider";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "LinguaManager | African Language Schools Platform",
  description: "A premium SaaS platform designed for African language schools to manage students, courses, billing, and learning environments.",
  manifest: "/manifest.webmanifest",
  applicationName: "LinguaManager",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LinguaManager",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <PwaProvider />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
