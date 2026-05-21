"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/components/theme-provider";

const THEME_OPTIONS = [
  {
    value: "light" as const,
    label: "Mode clair",
    icon: Sun,
  },
  {
    value: "dark" as const,
    label: "Mode sombre",
    icon: Moon,
  },
  {
    value: "system" as const,
    label: "Systeme",
    icon: Laptop,
  },
];

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const ActiveIcon = resolvedTheme === "dark" ? Moon : Sun;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="text-slate-500 hover:text-slate-900">
          <ActiveIcon className="h-4 w-4" />
          <span className="sr-only">Changer le theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {THEME_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => setTheme(option.value)}
            className="flex items-center gap-2"
          >
            <option.icon className="h-4 w-4" />
            <span>{option.label}</span>
            {theme === option.value && (
              <span className="ml-auto text-[10px] font-semibold uppercase text-indigo-600">
                Actif
              </span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
