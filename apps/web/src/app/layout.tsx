import { cn } from "@/lib/utils";
import { FloatingNav } from "@oos/ui";
import "@oos/ui/styles";
import { Beaker, FileText, Home, Mic, User } from "lucide-react";
import { ThemeProvider } from "next-themes";
import { Inter, Space_Grotesk } from "next/font/google";
import "./../styles/globals.css";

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

// FloatingNav items for non-shell pages
const navItems = [
  { name: "Home", link: "/", icon: <Home className="w-4 h-4" /> },
  { name: "Episodes", link: "/episodes", icon: <Mic className="w-4 h-4" /> },
  { name: "Blog", link: "/blog", icon: <FileText className="w-4 h-4" /> },
  { name: "About", link: "/about", icon: <User className="w-4 h-4" /> },
  { name: "Lab", link: "/lab", icon: <Beaker className="w-4 h-4" /> },
];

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
