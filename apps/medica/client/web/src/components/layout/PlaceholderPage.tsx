"use client";

import { motion } from "framer-motion";
import { Construction, ArrowLeft, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { cn } from "@/lib/utils";

interface PlaceholderAction {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: "primary" | "secondary";
}

interface PlaceholderPageProps {
  title: string;
  subtitle?: string;
  description?: string;
  icon?: LucideIcon;
  iconColor?: string;
  actions?: PlaceholderAction[];
  backHref?: string;
  backLabel?: string;
  comingSoon?: boolean;
  children?: React.ReactNode;
}

export function PlaceholderPage({
  title,
  subtitle,
  description,
  icon: Icon = Construction,
  iconColor = "text-cyan-400",
  actions = [],
  backHref,
  backLabel = "Go back",
  comingSoon = true,
  children,
}: PlaceholderPageProps) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="w-full max-w-xl text-center"
      >
        {/* Icon */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          className="mb-6 flex justify-center"
        >
          <div
            className={cn(
              "flex h-20 w-20 items-center justify-center rounded-2xl",
              "bg-white/5 border border-white/10",
              "shadow-[0_0_30px_rgba(34,211,238,0.15)]"
            )}
          >
            <Icon className={cn("h-10 w-10", iconColor)} />
          </div>
        </motion.div>

        {/* Title */}
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.3 }}
          className="text-3xl font-bold text-white"
        >
          {title}
        </motion.h1>

        {/* Subtitle */}
        {subtitle && (
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.3 }}
            className="mt-2 text-lg text-slate-300"
          >
            {subtitle}
          </motion.p>
        )}

        {/* Coming Soon Badge */}
        {comingSoon && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.25, duration: 0.3 }}
            className="mt-4 flex justify-center"
          >
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1",
                "bg-amber-500/10 border border-amber-500/20",
                "text-xs font-medium text-amber-300 uppercase tracking-wider"
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              Coming Soon
            </span>
          </motion.div>
        )}

        {/* Description */}
        {description && (
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.3 }}
            className="mt-6 text-sm text-slate-400 leading-relaxed"
          >
            {description}
          </motion.p>
        )}

        {/* Custom Content */}
        {children && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.3 }}
            className="mt-6"
          >
            {children}
          </motion.div>
        )}

        {/* Actions */}
        {actions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.3 }}
            className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3"
          >
            {actions.map((action, idx) => {
              const buttonClasses = cn(
                "inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5",
                "text-sm font-medium transition-all duration-200",
                action.variant === "primary"
                  ? "bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 border border-cyan-500/30"
                  : "bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10"
              );

              if (action.href) {
                const isInternal = action.href.startsWith("/");
                return (
                  <div key={idx} className="contents">
                    {isInternal ? (
                      <Link
                        href={action.href as Route}
                        className={buttonClasses}
                      >
                        {action.label}
                      </Link>
                    ) : (
                      <a href={action.href} className={buttonClasses}>
                        {action.label}
                      </a>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={idx}
                  onClick={action.onClick}
                  className={buttonClasses}
                >
                  {action.label}
                </button>
              );
            })}
          </motion.div>
        )}

        {/* Back Link */}
        {backHref && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.3 }}
            className="mt-8"
          >
            <Link
              href={backHref as Route}
              className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-300 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              {backLabel}
            </Link>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}

export default PlaceholderPage;
