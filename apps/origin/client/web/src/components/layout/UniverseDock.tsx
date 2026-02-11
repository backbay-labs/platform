"use client";

import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Flower } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactElement } from "react";

import {
  type NavItem,
  type NavSection,
  type NavUserContext,
  type RealmConfig,
  getVisibleNavSections,
  isNavItemActive,
  realmConfigs,
} from "@/config/nav";
import { cn } from "@/lib/utils";
import {
  SidebarFeaturedCard,
  SidebarLink,
  SidebarModule,
  SidebarRealmsSection,
  SidebarSection,
  useSidebar,
} from "@/compat/oos-stubs";

// ============================================================================
// TYPES
// ============================================================================

interface UniverseDockProps {
  user?: NavUserContext;
  className?: string;
}

interface CollapsibleNavItemProps {
  item: NavItem;
  section: NavSection;
  isActive: boolean;
  pathname: string;
  sidebarOpen: boolean;
  index: number;
}

// ============================================================================
// COLLAPSIBLE NAV ITEM
// ============================================================================

function CollapsibleNavItem({
  item,
  section,
  isActive,
  pathname,
  sidebarOpen,
  index,
}: CollapsibleNavItemProps) {
  const [isExpanded, setIsExpanded] = useState(isActive);
  const hasChildren = item.children && item.children.length > 0;
  const Icon = item.icon;

  // Check if any child is active
  const activeChild = item.children?.find((child) =>
    isNavItemActive(child, pathname)
  );

  // Auto-expand if a child is active
  useMemo(() => {
    if (activeChild) {
      setIsExpanded(true);
    }
  }, [activeChild]);

  if (!hasChildren) {
    return (
      <SidebarLink
        key={item.id}
        link={{
          label: item.label,
          href: item.href,
          icon: <Icon className="h-4 w-4 flex-shrink-0" />,
        }}
        accent={section.accent}
        hasActivity={item.hasActivity}
        active={isActive}
        index={index}
        className={isActive ? "bg-white/5 border-l-2 border-cyan-neon" : ""}
      />
    );
  }

  return (
    <div className="flex flex-col">
      {/* Parent item with expand toggle */}
      <div className="relative group/nav-parent">
        <SidebarLink
          key={item.id}
          link={{
            label: item.label,
            href: item.href,
            icon: <Icon className="h-4 w-4 flex-shrink-0" />,
          }}
          accent={section.accent}
          hasActivity={item.hasActivity}
          active={isActive && !activeChild}
          index={index}
          className={cn(
            isActive && !activeChild ? "bg-white/5 border-l-2 border-cyan-neon" : "",
            "pr-8" // Make room for chevron
          )}
        />
        {/* Expand/collapse button */}
        {sidebarOpen && (
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsExpanded(!isExpanded);
            }}
            className={cn(
              "absolute right-2 top-1/2 -translate-y-1/2",
              "p-1 rounded-md",
              "text-slate-500 hover:text-slate-300",
              "transition-colors duration-150"
            )}
          >
            <motion.div
              animate={{ rotate: isExpanded ? 180 : 0 }}
              transition={{ duration: 0.15 }}
            >
              <ChevronDown className="h-3 w-3" />
            </motion.div>
          </button>
        )}
      </div>

      {/* Children */}
      <AnimatePresence initial={false}>
        {sidebarOpen && isExpanded && item.children && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="ml-4 pl-2 border-l border-white/5 mt-0.5 space-y-0.5">
              {item.children.map((child, childIdx) => {
                const ChildIcon = child.icon;
                const isChildActive = isNavItemActive(child, pathname);
	                return (
	                  <Link
	                    key={child.id}
	                    href={child.href as Route}
	                    className={cn(
	                      "flex items-center gap-2 py-1.5 px-2 rounded-md text-[11px]",
	                      "transition-colors duration-150",
	                      isChildActive
                        ? "bg-white/5 text-cyan-100"
                        : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]"
                    )}
                  >
                    <ChildIcon className="h-3 w-3 flex-shrink-0" />
                    <span>{child.label}</span>
                  </Link>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================================================
// REALM CARDS
// ============================================================================

function RealmCards({ realms }: { realms: RealmConfig[] }) {
  return (
    <SidebarRealmsSection>
      {realms.map((realm, idx) => {
        const Icon = realm.icon || Flower;
        return (
          <SidebarFeaturedCard
            key={realm.id}
            link={{
              label: realm.name,
              href: realm.href,
              icon: <Icon className="h-5 w-5 flex-shrink-0" />,
            }}
            title={realm.name}
            subtitle={realm.subtitle}
            pixelColors={realm.pixelColors}
            accentColor={realm.accentColor as "teal" | "violet" | "amber"}
            locked={realm.isLocked}
            compact
            pixelGap={5}
            pixelSpeed={35}
            index={idx}
          />
        );
      })}
    </SidebarRealmsSection>
  );
}

// ============================================================================
// UNIVERSE DOCK (MAIN COMPONENT)
// ============================================================================

export function UniverseDock({ user, className }: UniverseDockProps) {
  const { open: sidebarOpen } = useSidebar();
  const pathname = usePathname();

  // Get visible sections based on user role
  const visibleSections = useMemo(
    () => getVisibleNavSections(user),
    [user]
  );

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {visibleSections.map((section, sectionIdx) => (
        <SidebarModule
          key={section.id}
          accent={section.accent}
          glowIntensity="subtle"
          index={sectionIdx}
        >
          <SidebarSection
            title={section.title}
            accent={section.accent}
            index={sectionIdx}
          />
          <div className="flex flex-col gap-0.5">
            {section.items.map((item, itemIdx) => {
              const isActive = isNavItemActive(item, pathname);
              return (
                <CollapsibleNavItem
                  key={item.id}
                  item={item}
                  section={section}
                  isActive={isActive}
                  pathname={pathname}
                  sidebarOpen={sidebarOpen}
                  index={sectionIdx * 10 + itemIdx}
                />
              );
            })}
          </div>
        </SidebarModule>
      ))}

      {/* Realm Cards at bottom */}
      <RealmCards realms={realmConfigs} />
    </div>
  );
}

export default UniverseDock;
