"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import api, { getApiErrorMessage } from "@/lib/api";
import { AlertTriangle, Loader2, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type MaintenanceStatus = {
  enabled: boolean;
  isActive: boolean;
  isScheduled: boolean;
  status: "inactive" | "scheduled" | "active";
  message: string;
  startsAt: string | null;
  estimatedDurationHours: number | null;
  updatedAt: string | null;
};

export default function MaintenancePage() {
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get("/settings/maintenance/public-status");
      setStatus(response.data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Impossible de charger l'etat de maintenance."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(248,113,113,0.16),_transparent_40%),linear-gradient(180deg,#f8fafc_0%,#eef2ff_100%)] px-6 py-12">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <div className="flex items-center gap-3 text-slate-700">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 shadow-sm">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
              Mode maintenance
            </p>
            <h1 className="text-3xl font-bold text-slate-900">LinguaManager</h1>
          </div>
        </div>

        <Card className="border-amber-200 bg-white/90 shadow-xl shadow-slate-200/60 backdrop-blur">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-slate-900">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Statut plateforme
            </CardTitle>
            <CardDescription>
              Cette page reste accessible pendant la maintenance pour vous tenir informes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin" />
                Verification du statut en cours...
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                {error}
              </div>
            ) : status ? (
              <>
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
                    {status.status === "scheduled" ? "Maintenance planifiee" : status.status === "active" ? "Maintenance active" : "Plateforme disponible"}
                  </p>
                  <p className="mt-3 text-lg font-semibold text-slate-900">{status.message}</p>
                  <div className="mt-4 grid gap-3 text-sm text-slate-600 md:grid-cols-3">
                    <div className="rounded-xl bg-white/80 p-3">
                      <div className="text-xs uppercase tracking-wide text-slate-400">Debut</div>
                      <div className="mt-1 font-medium text-slate-900">
                        {status.startsAt ? new Date(status.startsAt).toLocaleString("fr-FR") : "Immediat"}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <div className="text-xs uppercase tracking-wide text-slate-400">Duree estimee</div>
                      <div className="mt-1 font-medium text-slate-900">
                        {status.estimatedDurationHours ? `${status.estimatedDurationHours} h` : "Non precisee"}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <div className="text-xs uppercase tracking-wide text-slate-400">Derniere mise a jour</div>
                      <div className="mt-1 font-medium text-slate-900">
                        {status.updatedAt ? new Date(status.updatedAt).toLocaleString("fr-FR") : "N/A"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button onClick={loadStatus}>Actualiser</Button>
                  <Button asChild variant="outline">
                    <Link href="/login">Retour a la connexion</Link>
                  </Button>
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
