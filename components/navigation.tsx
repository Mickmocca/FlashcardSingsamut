"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BookOpen, Home, FileText, Gamepad2, Library, Zap } from "lucide-react";

const navigationItems = [
  { name: "Home",            href: "/",               icon: Home },
  // New: Multiple Choice (your old MCQ page)
  { name: "Multiple Choice", href: "/multiple-choice", icon: FileText },
  // Flashcards flip view (new QA page)
  { name: "Flashcards",      href: "/flashcards",      icon: BookOpen },
  { name: "Guessing Word",   href: "/guessing-word",   icon: Gamepad2 },
  { name: "Guessing Game",   href: "/guessing-game",   icon: Zap },
  { name: "Templates",       href: "/templates",       icon: Library },
];

export function Navigation() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-black/40 backdrop-blur-md border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center space-x-2">
            <img
              src="/micklogo.png"
              alt="Logo"
              className="w-16 h-16 rounded-lg object-cover"
            />
            <span className="text-xl font-bold text-white">StudySpace</span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center space-x-1">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Button
                  key={item.name}
                  asChild
                  variant="ghost"
                  className={cn(
                    "text-white hover:text-white hover:bg-black/30 transition-colors",
                    active && "text-white bg-black/40"
                  )}
                >
                  <Link href={item.href} className="flex items-center space-x-2">
                    <Icon className="w-4 h-4" />
                    <span>{item.name}</span>
                  </Link>
                </Button>
              );
            })}
          </div>

          {/* Mobile Nav */}
          <div className="md:hidden flex items-center space-x-1">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Button
                  key={item.name}
                  asChild
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "text-white hover:text-white hover:bg-black/30 transition-colors p-2",
                    active && "text-white bg-black/40"
                  )}
                >
                  <Link href={item.href}>
                    <Icon className="w-4 h-4" />
                    <span className="sr-only">{item.name}</span>
                  </Link>
                </Button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
}
