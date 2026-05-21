"use client";

import { useAuthStore } from "@/hooks/use-auth-store";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { AlertCircle, LogOut, Mail, Phone } from "lucide-react";

export default function SuspendedPage() {
    const { user, logout } = useAuthStore();
    const router = useRouter();
    const [schoolInfo, setSchoolInfo] = useState<any>(null);

    useEffect(() => {
        if (!user) {
            router.push("/login");
            return;
        }

        // If Super Admin, they shouldn't be here
        if (user.role === "SUPER_ADMIN") {
            router.push("/dashboard");
            return;
        }

        fetchSchoolStatus();
    }, [user, router]);

    const fetchSchoolStatus = async () => {
        try {
            const res = await api.get("/schools/my-school");
            setSchoolInfo(res.data);

            // If school is now ACTIVE, redirect back
            if (res.data.subscriptionStatus !== "SUSPENDED") {
                router.push("/dashboard");
            }
        } catch (error) {
            console.warn("Error checking school status", error);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center space-y-6 border border-red-100">
                <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                    <AlertCircle className="text-red-600 h-10 w-10" />
                </div>

                <div className="space-y-2">
                    <h1 className="text-2xl font-bold text-slate-900">Accès Restreint</h1>
                    <p className="text-slate-500">
                        L'accès à l'établissement <span className="font-semibold text-slate-700">{schoolInfo?.name || "..."}</span> est temporairement suspendu.
                    </p>
                </div>

                {schoolInfo?.suspendedReason && (
                    <div className="bg-red-50 p-4 rounded-lg text-sm text-red-800 text-left border border-red-100">
                        <p className="font-bold mb-1 underline">Motif de la suspension :</p>
                        <p>{schoolInfo.suspendedReason}</p>
                    </div>
                )}

                <p className="text-sm text-slate-500">
                    Si vous pensez qu'il s'agit d'une erreur ou pour régulariser votre situation, veuillez contacter l'administrateur de la plateforme.
                </p>

                <div className="grid grid-cols-2 gap-4 pt-4">
                    <Button variant="outline" className="gap-2" onClick={() => window.location.reload()}>
                        <Mail size={16} /> Support
                    </Button>
                    <Button variant="outline" className="gap-2" onClick={() => window.location.reload()}>
                        <Phone size={16} /> Contact
                    </Button>
                </div>

                <div className="pt-6 border-t">
                    <Button variant="ghost" className="w-full text-slate-500 gap-2 hover:bg-slate-100" onClick={logout}>
                        <LogOut size={16} /> Se déconnecter
                    </Button>
                </div>
            </div>
        </div>
    );
}
