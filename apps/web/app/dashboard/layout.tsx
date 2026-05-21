"use client";

import { useAuthStore } from "@/hooks/use-auth-store";
import { useFeatures } from "@/hooks/use-features";
import { useRouter, usePathname } from "next/navigation";
import { useEffect } from "react";
import Link from "next/link";
import api from "@/lib/api";
import {
    BarChart3,
    School,
    Users,
    User,
    CalendarRange,
    Settings,
    LogOut,
    LayoutDashboard,
    Bell,
    CreditCard,
    RefreshCw,
    History,
    Wallet,
    Zap,
    ArrowUpRight,
    ShieldCheck,
    Palette,
    LifeBuoy,
    GraduationCap,
    Menu,
    FileText,
    Download,
    BellRing,
} from "lucide-react";
import { NotificationsDropdown } from "@/components/notifications-dropdown";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { CommandMenu } from "@/components/command-menu";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { Toaster } from "@/components/ui/sonner";
import { ThemeToggle } from "@/components/theme-toggle";
import { DashboardHotkeys } from "@/components/dashboard-hotkeys";

interface NavItem {
    label: string;
    href: string;
    icon: any;
    roles: string[];
    requiredPermissions?: string[];
}

const navItems: NavItem[] = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Ecoles", href: "/dashboard/schools", icon: School, roles: ["SUPER_ADMIN"], requiredPermissions: ["schools.view"] },
    { label: "Abonnements", href: "/dashboard/subscriptions", icon: Zap, roles: ["SUPER_ADMIN"], requiredPermissions: ["subscriptions.view"] },
    { label: "Demandes", href: "/dashboard/renewal-requests", icon: RefreshCw, roles: ["SUPER_ADMIN"], requiredPermissions: ["subscriptions.view"] },
    { label: "Plans", href: "/dashboard/plans", icon: CreditCard, roles: ["SUPER_ADMIN"], requiredPermissions: ["plans.view"] },
    { label: "Transactions", href: "/dashboard/transactions", icon: ArrowUpRight, roles: ["SUPER_ADMIN"], requiredPermissions: ["transactions.view"] },
    { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3, roles: ["SUPER_ADMIN"], requiredPermissions: ["dashboard.view"] },
    { label: "Alertes", href: "/dashboard/alerts", icon: BellRing, roles: ["SUPER_ADMIN"], requiredPermissions: ["dashboard.view"] },
    { label: "Audit", href: "/dashboard/audit-logs", icon: History, roles: ["SUPER_ADMIN"], requiredPermissions: ["audit.view"] },
    { label: "Utilisateurs", href: "/dashboard/users", icon: Users, roles: ["SUPER_ADMIN"], requiredPermissions: ["users.view"] },
    { label: "Equipe", href: "/dashboard/super-admins", icon: ShieldCheck, roles: ["SUPER_ADMIN"], requiredPermissions: ["super_admins.manage"] },
    { label: "Monitoring", href: "/dashboard/monitoring", icon: Zap, roles: ["SUPER_ADMIN"], requiredPermissions: ["monitoring.view"] },
    { label: "Support", href: "/dashboard/support", icon: LifeBuoy, roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Notifications", href: "/dashboard/notifications", icon: Bell, roles: ["SUPER_ADMIN"], requiredPermissions: ["notifications.manage"] },
    { label: "Rapports", href: "/dashboard/reports", icon: BarChart3, roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "SECRETARY", "READER"], requiredPermissions: ["reports.view"] },
    { label: "Exports", href: "/dashboard/exports", icon: Download, roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "SECRETARY", "READER"], requiredPermissions: ["exports.view"] },
    { label: "Branding", href: "/dashboard/branding", icon: Palette, roles: ["SUPER_ADMIN"] },
    { label: "Etudiants", href: "/dashboard/students", icon: Users, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Cours", href: "/dashboard/courses", icon: GraduationCap, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Enseignants", href: "/dashboard/teachers", icon: User, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Inscriptions", href: "/dashboard/enrollments", icon: GraduationCap, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Sessions", href: "/dashboard/sessions", icon: CalendarRange, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Paiements", href: "/dashboard/payments", icon: Wallet, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Relances", href: "/dashboard/reminders", icon: BellRing, roles: ["SCHOOL_ADMIN", "SECRETARY"] },
    { label: "Documents", href: "/dashboard/documents", icon: FileText, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Abonnement", href: "/dashboard/subscription", icon: CreditCard, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Statistiques", href: "/dashboard/stats", icon: BarChart3, roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"] },
    { label: "Parametres", href: "/dashboard/school-settings", icon: Settings, roles: ["SCHOOL_ADMIN"] },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { user, logout, isAuthenticated, hasHydrated, updateUser } = useAuthStore();
    const { fetchFeatures } = useFeatures();
    const router = useRouter();
    const pathname = usePathname();

    const syncSuperAdminAccess = async () => {
        try {
            const res = await api.get("/settings/me/access");
            const nextPermissions = res.data?.permissions || [];
            const currentPermissions = user?.permissions || [];
            if (JSON.stringify(nextPermissions) !== JSON.stringify(currentPermissions)) {
                updateUser({ permissions: nextPermissions });
            }
        } catch (error) {
            console.warn("Error syncing super admin access", error);
        }
    };

    useEffect(() => {
        if (hasHydrated && !isAuthenticated) {
            router.push("/login");
            return;
        }

        if (hasHydrated && isAuthenticated && user) {
            if (user.role === "SUPER_ADMIN") {
                void syncSuperAdminAccess();
            }

            if (user.role !== "SUPER_ADMIN" && user.schoolId) {
                void checkSuspension();
                fetchFeatures(user.schoolId);
            }
        }
    }, [isAuthenticated, hasHydrated, router, user, fetchFeatures]);

    const checkSuspension = async () => {
        try {
            const res = await api.get("/schools/my-school");
            if (res.data.subscriptionStatus === "SUSPENDED" && pathname !== "/suspended") {
                router.push("/suspended");
            }
        } catch (error) {
            console.warn("Error checking suspension", error);
        }
    };

    if (!hasHydrated) return null;
    if (!isAuthenticated || !user) return null;

    const hasSuperAdminPermission = (requiredPermissions?: string[]) => {
        if (user.role !== "SUPER_ADMIN" || !requiredPermissions?.length) {
            return true;
        }

        if (!user.permissions || user.permissions.length === 0) {
            return true;
        }

        if (user.permissions.includes("superadmin.full_access")) {
            return true;
        }

        return requiredPermissions.some((permission) => user.permissions?.includes(permission));
    };

    const filteredNavItems = navItems.filter(
        (item) => item.roles.includes(user.role) && hasSuperAdminPermission(item.requiredPermissions)
    );

    return (
        <div className="flex h-screen bg-slate-50 flex-col">
            <ImpersonationBanner />
            <div className="flex flex-1 overflow-hidden">
                <aside className="hidden md:flex w-64 bg-white border-r border-slate-200 flex-col">
                    <div className="p-6">
                        <Link href="/dashboard" className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
                                <span className="text-white font-bold">L</span>
                            </div>
                            <span className="font-heading text-xl font-bold text-slate-900 tracking-tight">
                                Lingua<span className="text-indigo-600">M</span>
                            </span>
                        </Link>
                    </div>

                    <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
                        {filteredNavItems.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${pathname === item.href
                                    ? "bg-indigo-50 text-indigo-700 font-medium"
                                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                    }`}
                            >
                                <item.icon size={20} />
                                <span>{item.label}</span>
                            </Link>
                        ))}
                    </nav>

                    <div className="p-4 border-t border-slate-200 space-y-2">
                        <div className="px-3 py-2 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-700 font-bold text-xs">
                                {user.name?.charAt(0) || "U"}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-slate-900 truncate">{user.name}</p>
                                <p className="text-xs text-slate-500 truncate lowercase">{user.role.replace("_", " ")}</p>
                            </div>
                        </div>
                        <Button
                            variant="ghost"
                            className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50 gap-3"
                            onClick={logout}
                        >
                            <LogOut size={20} />
                            <span>Deconnexion</span>
                        </Button>
                    </div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden min-w-0">
                    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-8">
                        <div className="flex items-center gap-4">
                            <div className="md:hidden">
                                <Sheet>
                                    <SheetTrigger asChild>
                                        <Button variant="ghost" size="icon" className="-ml-2">
                                            <Menu className="h-5 w-5" />
                                            <span className="sr-only">Toggle menu</span>
                                        </Button>
                                    </SheetTrigger>
                                    <SheetContent side="left" className="w-72 p-0 flex flex-col">
                                        <div className="p-6">
                                            <Link href="/dashboard" className="flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
                                                    <span className="text-white font-bold">L</span>
                                                </div>
                                                <span className="font-heading text-xl font-bold text-slate-900 tracking-tight">
                                                    Lingua<span className="text-indigo-600">M</span>
                                                </span>
                                            </Link>
                                        </div>
                                        <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
                                            {filteredNavItems.map((item) => (
                                                <Link
                                                    key={item.href}
                                                    href={item.href}
                                                    className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${pathname === item.href
                                                        ? "bg-indigo-50 text-indigo-700 font-medium"
                                                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                                        }`}
                                                >
                                                    <item.icon size={20} />
                                                    <span>{item.label}</span>
                                                </Link>
                                            ))}
                                        </nav>
                                        <div className="p-4 border-t border-slate-200 space-y-2 pb-8">
                                            <div className="px-3 py-2 flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-700 font-bold text-xs">
                                                    {user.name?.charAt(0) || "U"}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-slate-900 truncate">{user.name}</p>
                                                    <p className="text-xs text-slate-500 truncate lowercase">{user.role.replace("_", " ")}</p>
                                                </div>
                                            </div>
                                            <Button
                                                variant="ghost"
                                                className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50 gap-3"
                                                onClick={logout}
                                            >
                                                <LogOut size={20} />
                                                <span>Deconnexion</span>
                                            </Button>
                                        </div>
                                    </SheetContent>
                                </Sheet>
                            </div>
                            <h1 className="font-heading text-lg font-semibold text-slate-900 truncate max-w-[100px] sm:max-w-xs md:max-w-md">
                                {navItems.find((item) => item.href === pathname)?.label || "Dashboard"}
                            </h1>
                        </div>
                        <div className="flex items-center gap-2 md:gap-4">
                            <CommandMenu />
                            <DashboardHotkeys />
                            <ThemeToggle />
                            <NotificationsDropdown />
                        </div>
                    </header>

                    <div className="flex-1 overflow-auto p-4 md:p-8">
                        {children}
                    </div>
                </main>
            </div>
            <Toaster position="top-right" />
        </div>
    );
}
