import { cn } from "@/lib/utils";
import "@backbay/glia/styles";
import { ThemeProvider } from "next-themes";
import { Inter, Space_Grotesk } from "next/font/google";
import "../styles/globals.css";

// Force dynamic rendering for all routes — the @backbay/glia dist contains
// inlined CJS shim code (use-sync-external-store) that Turbopack cannot
// prerender. Once glia ships a pure-ESM build this can be removed.
export const dynamic = "force-dynamic";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
});

export const metadata = {
  title: "Out of Scope",
  description: "Neurodivergent minds, AI systems, and everything your spec forgot.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={cn(
          "bg-[#02040a] text-foreground antialiased font-sans selection:bg-cyan-neon selection:text-black",
          inter.variable,
          spaceGrotesk.variable
        )}
      >
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
