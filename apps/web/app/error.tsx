"use client";

import { useEffect } from "react";
import { AlertCircle, RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        // Log the error to an error reporting service
        console.error("Global Error Caught:", error);
    }, [error]);

    return (
        <div className="flex h-screen w-full flex-col items-center justify-center bg-slate-50 px-4 text-center">
            <div className="bg-white p-8 rounded-2xl shadow-sm border border-red-100 max-w-md w-full">
                <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <AlertCircle className="w-8 h-8" />
                </div>
                <h1 className="text-2xl font-bold font-heading text-slate-900 mb-2">Une erreur est survenue</h1>
                <p className="text-slate-500 mb-8 max-h-32 overflow-y-auto text-sm bg-slate-50 p-3 rounded-lg border border-slate-100 text-left">
                    {error.message || "Impossible de charger la ressource. Veuillez réessayer."}
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Button onClick={() => reset()} className="bg-indigo-600 hover:bg-indigo-700">
                        <RotateCcw className="w-4 h-4 mr-2" /> Réessayer
                    </Button>
                    <Button variant="outline" asChild>
                        <a href="/dashboard">
                            <Home className="w-4 h-4 mr-2" /> Retour au tableau de bord
                        </a>
                    </Button>
                </div>
            </div>
        </div>
    );
}
