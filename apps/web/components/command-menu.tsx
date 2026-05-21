"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  BarChart3,
  Bell,
  BookOpen,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  LifeBuoy,
  School,
  Search,
  Settings,
  User,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";

type SearchResults = {
  schools?: any[];
  users?: any[];
  transactions?: any[];
  students?: any[];
  teachers?: any[];
  enrollments?: any[];
  payments?: any[];
  documents?: any[];
};

export function CommandMenu() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResults | null>(null);

  const hasPermission = (required?: string[]) => {
    if (user?.role !== "SUPER_ADMIN" || !required?.length) {
      return true;
    }

    if (!user.permissions || user.permissions.length === 0) {
      return true;
    }

    if (user.permissions.includes("superadmin.full_access")) {
      return true;
    }

    return required.some((permission) => user.permissions?.includes(permission));
  };

  const quickLinks = useMemo(() => {
    if (user?.role === "SUPER_ADMIN") {
      return [
        { label: "Dashboard central", href: "/dashboard", icon: LayoutDashboard, permissions: ["dashboard.view"] },
        { label: "Analytics plateforme", href: "/dashboard/analytics", icon: BarChart3, permissions: ["dashboard.view"] },
        { label: "Centre alertes", href: "/dashboard/alerts", icon: Bell, permissions: ["dashboard.view"] },
        { label: "Gerer les ecoles", href: "/dashboard/schools", icon: School, permissions: ["schools.view"] },
        { label: "Utilisateurs globaux", href: "/dashboard/users", icon: Users, permissions: ["users.view"] },
        { label: "Exports plateforme", href: "/dashboard/exports", icon: Download, permissions: ["exports.view"] },
        { label: "Transactions plateforme", href: "/dashboard/transactions", icon: CreditCard, permissions: ["transactions.view"] },
        { label: "Monitoring", href: "/dashboard/monitoring", icon: Zap, permissions: ["monitoring.view"] },
        { label: "Parametres plateforme", href: "/dashboard/settings", icon: Settings, permissions: ["settings.manage"] },
        { label: "Variables environnement", href: "/dashboard/settings/environment", icon: Settings, permissions: ["settings.manage"] },
        { label: "Support", href: "/dashboard/support", icon: LifeBuoy, permissions: ["support.view"] },
        { label: "Base de connaissances", href: "/dashboard/support/knowledge-base", icon: BookOpen, permissions: ["support.view"] },
      ];
    }

      return [
        { label: "Dashboard ecole", href: "/dashboard", icon: LayoutDashboard },
        { label: "Eleves", href: "/dashboard/students", icon: Users },
        { label: "Cours", href: "/dashboard/courses", icon: GraduationCap },
        { label: "Enseignants", href: "/dashboard/teachers", icon: User },
        { label: "Inscriptions", href: "/dashboard/enrollments", icon: GraduationCap },
        { label: "Paiements", href: "/dashboard/payments", icon: Wallet },
        { label: "Documents", href: "/dashboard/documents", icon: FileText },
        { label: "Exports", href: "/dashboard/exports", icon: Download },
        { label: "Base de connaissances", href: "/dashboard/support/knowledge-base", icon: BookOpen },
        { label: "Abonnement", href: "/dashboard/subscription", icon: CreditCard },
        { label: "Rapports", href: "/dashboard/reports", icon: BookOpen },
        { label: "Notifications", href: "/dashboard/notifications", icon: Bell },
      ...(user?.role === "SCHOOL_ADMIN"
        ? [{ label: "Parametres ecole", href: "/dashboard/school-settings", icon: Settings }]
        : []),
    ];
  }, [user?.permissions, user?.role]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  useEffect(() => {
    if (!query || query.length < 2) {
      setResults(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const response = await api.get(`/search/global?q=${encodeURIComponent(query)}`);
        setResults(response.data.results);
      } catch (error) {
        console.error("Erreur de recherche", error);
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const runCommand = (command: () => void) => {
    setOpen(false);
    command();
  };

  const resultGroups = [
    {
      key: "schools",
      heading: "Ecoles",
      items: results?.schools || [],
      icon: School,
      label: (item: any) => `${item.name} (${item.subscriptionStatus || "N/A"})`,
      onSelect: (item: any) => router.push(`/dashboard/schools/${item.id}`),
    },
    {
      key: "users",
      heading: "Utilisateurs",
      items: results?.users || [],
      icon: Users,
      label: (item: any) => `${item.name || item.email} (${item.role})`,
      description: (item: any) => item.email,
      onSelect: (item: any) =>
        item.school?.id
          ? router.push(`/dashboard/schools/${item.school.id}`)
          : router.push("/dashboard/users"),
    },
    {
      key: "transactions",
      heading: "Transactions",
      items: results?.transactions || [],
      icon: CreditCard,
      label: (item: any) => `${item.reference || item.id} - ${item.amount} FCFA`,
      description: (item: any) => item.school?.name || "Plateforme",
      onSelect: (item: any) => router.push(`/dashboard/transactions/${item.id}`),
    },
    {
      key: "students",
      heading: "Eleves",
      items: results?.students || [],
      icon: Users,
      label: (item: any) => item.name,
      description: (item: any) => item.email || item.phone || item.teacher || "",
      onSelect: (item: any) => router.push(`/dashboard/students/${item.id}`),
    },
    {
      key: "teachers",
      heading: "Enseignants",
      items: results?.teachers || [],
      icon: User,
      label: (item: any) => item.displayName || item.fullName,
      description: (item: any) => (item.languages || []).join(", "),
      onSelect: (item: any) => router.push(`/dashboard/teachers/${item.id}`),
    },
    {
      key: "enrollments",
      heading: "Inscriptions",
      items: results?.enrollments || [],
      icon: GraduationCap,
      label: (item: any) =>
        `${item.language} ${item.level} - ${item.student?.name || "Eleve"}`,
      description: (item: any) =>
        `${item.session?.name || "Sans session"} · ${item.status}`,
      onSelect: (item: any) => router.push(`/dashboard/enrollments/${item.id}`),
    },
    {
      key: "payments",
      heading: "Paiements",
      items: results?.payments || [],
      icon: Wallet,
      label: (item: any) =>
        `${item.student?.name || "Eleve"} - ${item.amount} FCFA`,
      description: (item: any) =>
        `${item.enrollment?.language || item.purpose || "Paiement"} · ${new Date(item.date).toLocaleDateString("fr-FR")}`,
      onSelect: () => router.push("/dashboard/payments"),
    },
    {
      key: "documents",
      heading: "Documents",
      items: results?.documents || [],
      icon: FileText,
      label: (item: any) => item.name,
      description: (item: any) => item.type,
      onSelect: () => router.push("/dashboard/documents"),
    },
  ];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="hidden w-64 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-sm text-slate-400 transition-colors hover:bg-slate-100 md:flex"
      >
        <Search size={16} />
        <span>Rechercher eleves, paiements, documents...</span>
        <kbd className="ml-auto inline-flex h-5 items-center gap-1 rounded border bg-white px-1.5 font-mono text-[10px] font-medium text-slate-500">
          <span className="text-xs">Ctrl</span>K
        </kbd>
      </button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder="Rechercher une entite ou lancer une navigation..."
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>
            {loading ? "Recherche en cours..." : "Aucun resultat trouve."}
          </CommandEmpty>

          {!query && (
            <CommandGroup heading="Navigation rapide">
              {quickLinks.map((item) => (
                hasPermission((item as any).permissions) ? (
                <CommandItem
                  key={item.href}
                  onSelect={() => runCommand(() => router.push(item.href))}
                >
                  <item.icon className="mr-2 h-4 w-4" />
                  <span>{item.label}</span>
                </CommandItem>
                ) : null
              ))}
            </CommandGroup>
          )}

          {query && results && resultGroups.map((group) => {
            if (!group.items.length) return null;

            return (
              <div key={group.key}>
                <CommandSeparator />
                <CommandGroup heading={group.heading}>
                  {group.items.map((item: any) => (
                    <CommandItem
                      key={item.id}
                      onSelect={() => runCommand(() => group.onSelect(item))}
                    >
                      <group.icon className="mr-2 h-4 w-4 text-indigo-500" />
                      <div className="flex flex-col">
                        <span>{group.label(item)}</span>
                        {group.description && (
                          <span className="text-xs text-slate-400">
                            {group.description(item)}
                          </span>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </div>
            );
          })}

          {!query && user?.role === "SUPER_ADMIN" && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Rapports et logs">
                <CommandItem onSelect={() => runCommand(() => router.push("/dashboard/reports"))}>
                  <FileText className="mr-2 h-4 w-4" />
                  <span>Rapports</span>
                </CommandItem>
                {hasPermission(["audit.view"]) ? (
                <CommandItem onSelect={() => runCommand(() => router.push("/dashboard/audit-logs"))}>
                  <History className="mr-2 h-4 w-4" />
                  <span>Audit logs</span>
                </CommandItem>
                ) : null}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
