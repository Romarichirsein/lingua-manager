"use client";

import Link from "next/link";
import { CloudOff, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#dbeafe,transparent_50%),linear-gradient(180deg,#f8fafc,white)] p-6">
      <Card className="w-full max-w-xl border-slate-200 shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <CloudOff className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">Mode hors ligne</CardTitle>
          <CardDescription>
            L'application est ouverte sans connexion reseau. Les pages deja chargees restent accessibles, mais les operations d'ecriture peuvent echouer.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Recommandation : revenez sur le dashboard ou reconnectez-vous avant de creer un eleve, une inscription ou un paiement.
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="bg-indigo-600 hover:bg-indigo-700">
              <Link href="/dashboard">
                Retour au dashboard
              </Link>
            </Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              <RefreshCcw className="mr-2 h-4 w-4" /> Reessayer
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
