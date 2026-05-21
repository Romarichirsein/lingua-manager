"use client";

import { Lock, ArrowRight, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

interface FeatureLockedMessageProps {
    featureName: string;
    description?: string;
}

export function FeatureLockedMessage({ featureName, description }: FeatureLockedMessageProps) {
    return (
        <Card className="border-indigo-100 bg-indigo-50/30 shadow-sm overflow-hidden">
            <div className="h-1 bg-indigo-500 w-full" />
            <CardContent className="py-12 flex flex-col items-center text-center max-w-lg mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-indigo-100 flex items-center justify-center text-indigo-600 mb-6 shadow-sm">
                    <Lock size={32} />
                </div>

                <h3 className="text-2xl font-bold text-slate-900 mb-2">
                    {featureName} est verrouillé
                </h3>

                <div className="text-slate-600 mb-8 px-4">
                    {description || `Cette fonctionnalité n'est pas disponible sur votre plan actuel. Passez au plan supérieur pour débloquer cet outil et booster la productivité de votre établissement.`}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 w-full px-4">
                    <Button className="bg-indigo-600 hover:bg-indigo-700 flex-1 h-12 gap-2 shadow-md font-bold" asChild>
                        <Link href="/dashboard/school-settings">
                            <Star size={18} fill="currentColor" />
                            Voir les plans disponibles
                            <ArrowRight size={18} />
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-1 h-12 border-slate-200 text-slate-600 font-bold" onClick={() => window.history.back()}>
                        Retour
                    </Button>
                </div>

                <div className="mt-8 text-xs text-slate-400 font-medium uppercase tracking-widest flex items-center gap-2">
                    <span aria-hidden="true" className="inline-block w-8 h-px bg-slate-200" />
                    <span>LinguaManager Premium</span>
                    <span aria-hidden="true" className="inline-block w-8 h-px bg-slate-200" />
                </div>
            </CardContent>
        </Card>
    );
}
