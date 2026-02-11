import { FloatingNav } from "@/compat/oos-stubs";
import { Beaker, FileText, Home, Mic, User } from "lucide-react";

const navItems = [
  { name: "Home", link: "/", icon: <Home className="w-4 h-4" /> },
  { name: "Episodes", link: "/episodes", icon: <Mic className="w-4 h-4" /> },
  { name: "Blog", link: "/blog", icon: <FileText className="w-4 h-4" /> },
  { name: "About", link: "/about", icon: <User className="w-4 h-4" /> },
  { name: "Lab", link: "/lab", icon: <Beaker className="w-4 h-4" /> },
];

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-full min-h-screen overflow-hidden">
      <FloatingNav navItems={navItems} />
      <main className="relative z-10 w-full h-full">{children}</main>
    </div>
  );
}

