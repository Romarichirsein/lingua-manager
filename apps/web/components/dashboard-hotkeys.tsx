"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Keyboard, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/hooks/use-auth-store";

type ShortcutItem = {
  keys: string;
  description: string;
};

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName.toLowerCase();
  return (
    tagName === "input" ||
    tagName === "textarea" ||
    tagName === "select" ||
    target.isContentEditable
  );
}

export function DashboardHotkeys() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const [open, setOpen] = useState(false);

  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const isSchoolUser = ["SCHOOL_ADMIN", "SECRETARY", "READER"].includes(user?.role || "");
  const canCreateSchoolRecords =
    user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

  const shortcuts = useMemo<ShortcutItem[]>(() => {
    const baseShortcuts: ShortcutItem[] = [
      { keys: "Ctrl/Cmd + K", description: "Ouvrir la recherche globale" },
      { keys: "?", description: "Afficher cette aide clavier" },
    ];

    if (!isSchoolUser) {
      if (isSuperAdmin) {
        return [
          ...baseShortcuts,
          { keys: "Ctrl/Cmd + Shift + A", description: "Ouvrir le centre alertes" },
        ];
      }

      return baseShortcuts;
    }

    return [
      ...baseShortcuts,
      { keys: "Ctrl/Cmd + N", description: "Ouvrir le formulaire eleve" },
      { keys: "Ctrl/Cmd + Shift + N", description: "Ouvrir le wizard inscription" },
      { keys: "Ctrl/Cmd + P", description: "Ouvrir le paiement rapide" },
      { keys: "Ctrl/Cmd + Shift + E", description: "Ouvrir le centre d exports" },
      { keys: "Esc", description: "Fermer les modales Radix ouvertes" },
    ];
  }, [isSchoolUser, isSuperAdmin]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const withCommand = event.ctrlKey || event.metaKey;
      const isTyping = isEditableTarget(event.target);

      if (!withCommand && event.key === "?" && !isTyping) {
        event.preventDefault();
        setOpen(true);
        return;
      }

      if (isSuperAdmin && withCommand && event.shiftKey && key === "a" && !isTyping) {
        event.preventDefault();
        router.push("/dashboard/alerts");
        return;
      }

      if (!isSchoolUser || !withCommand) {
        return;
      }

      if (key === "e" && event.shiftKey) {
        event.preventDefault();
        router.push("/dashboard/exports");
        return;
      }

      if (!canCreateSchoolRecords || isTyping) {
        return;
      }

      if (key === "n" && event.shiftKey) {
        event.preventDefault();
        router.push("/dashboard/enrollments?action=create");
        return;
      }

      if (key === "n") {
        event.preventDefault();
        router.push("/dashboard/students?action=create");
        return;
      }

      if (key === "p") {
        event.preventDefault();
        router.push("/dashboard/payments?action=create");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canCreateSchoolRecords, isSchoolUser, isSuperAdmin, router]);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="text-slate-500 hover:text-slate-900"
        onClick={() => setOpen(true)}
      >
        <Keyboard className="h-4 w-4" />
        <span className="sr-only">Raccourcis clavier</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Raccourcis clavier</DialogTitle>
            <DialogDescription>
              Raccourcis disponibles sur le dashboard actuel.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {shortcuts.map((shortcut) => (
              <div
                key={shortcut.keys}
                className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3"
              >
                <div className="text-sm text-slate-600">{shortcut.description}</div>
                <kbd className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-600">
                  {shortcut.keys}
                </kbd>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <div className="flex items-center gap-2 font-semibold">
              <Search className="h-4 w-4" />
              Recherche globale
            </div>
            <p className="mt-1">
              Les raccourcis de creation reutilisent les modales existantes des pages
              Eleves, Inscriptions et Paiements.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
