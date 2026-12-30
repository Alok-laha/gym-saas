import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { PwaInstallProvider } from "@/components/pwa-install";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Gymflow | Gym management",
  description: "A clear workspace for gym members, packages, billing, and operations.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Gymflow",
    statusBarStyle: "default",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <PwaInstallProvider>{children}</PwaInstallProvider>
      </body>
    </html>
  );
}
