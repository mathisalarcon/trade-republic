import type { Metadata } from "next";
import { Space_Grotesk, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

/* 03 — Typographie : Space Grotesk donne le caractère tech, Inter assure la
   lisibilité de l’interface, JetBrains Mono aligne les chiffres au pixel. */
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-space-grotesk",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "Trade Republic",
  description: "Trading assisté par l’IA",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    /* `.dark` / `.light` est posé par next-themes avant le paint :
       suppressHydrationWarning couvre l’écart serveur / client. */
    <html
      lang="fr"
      suppressHydrationWarning
      className={cn(
        "h-full antialiased font-sans",
        spaceGrotesk.variable,
        inter.variable,
        jetBrainsMono.variable
      )}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
