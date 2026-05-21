"use client";

import { useState, useEffect } from "react";
import { useAuthStore } from "@/hooks/use-auth-store";
import { ShieldAlert, LogOut, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export function ImpersonationBanner() {
    const [isImpersonating, setIsImpersonating] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);
    const { setAuth } = useAuthStore();
    const router = useRouter();
    const [schoolId, setSchoolId] = useState<string | null>(null);

    useEffect(() => {
        const checkImpersonation = () => {
            const token = localStorage.getItem("original_admin_token");
            setIsImpersonating(!!token);
            setSchoolId(localStorage.getItem("impersonated_school_id"));
        };

        checkImpersonation();
        // Check periodically or on storage change
        window.addEventListener("storage", checkImpersonation);
        return () => window.removeEventListener("storage", checkImpersonation);
    }, []);

    const handleLeave = async () => {
        setIsLeaving(true);
        try {
            const originalToken = localStorage.getItem("original_admin_token");
            if (!originalToken) throw new Error("No original token found");

            // We need to restore the super admin token FIRST to make the DELETE request
            localStorage.setItem("auth_token", originalToken);
            import("@/lib/api").then(async ({ default: api }) => {
                if (schoolId) {
                    try {
                        await api.delete(`/schools/${schoolId}/impersonate`);
                    } catch (e) {
                        console.error("Failed to invalidate session on server", e);
                    }
                }

                localStorage.removeItem("original_admin_token");
                localStorage.removeItem("impersonated_school_id");

                toast.success("Retour à votre session administrateur");

                // Force reload to clear all states and re-auth
                window.location.href = "/dashboard";
            });
        } catch (error) {
            toast.error("Erreur lors du retour à la session");
            setIsLeaving(false);
        }
    };

    if (!isImpersonating) return null;

    return (
        <div className="bg-amber-600 text-white py-2 px-4 flex items-center justify-between text-sm font-medium sticky top-0 z-100 shadow-md border-b border-amber-500">
            <div className="flex items-center gap-2">
                <ShieldAlert size={18} className="animate-pulse" />
                <span>Mode Impersonnalisation Actif</span>
                <span className="hidden md:inline opacity-75 font-normal ml-2">Vous visualisez la plateforme comme un utilisateur d'école.</span>
            </div>
            <Button
                variant="outline"
                size="sm"
                onClick={handleLeave}
                disabled={isLeaving}
                className="h-8 bg-white/10 hover:bg-white/20 border-white/20 text-white gap-2"
            >
                {isLeaving ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
                Quitter la session
            </Button>
        </div>
    );
}
