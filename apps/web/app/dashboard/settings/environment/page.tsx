"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Loader2, RefreshCw, ShieldCheck, TerminalSquare } from "lucide-react";

type EnvironmentItem = {
  key: string;
  label: string;
  category: string;
  description: string;
  editable: boolean;
  sensitive: boolean;
  liveUpdate: boolean;
  defaultValue: string | null;
  value: string | null;
  previewValue: string;
  envName: string | null;
  settingKey: string | null;
  source: "process_env" | "platform_setting" | "default" | "unset";
  lockedByProcessEnv: boolean;
};

type EnvironmentPayload = {
  items: EnvironmentItem[];
  sections: Array<{
    category: string;
    items: EnvironmentItem[];
  }>;
  restart: {
    requestedAt: string | null;
    requestedBy: string | null;
    reason: string | null;
  };
  stats: {
    total: number;
    editable: number;
    lockedByProcessEnv: number;
    sensitive: number;
  };
};

function sourceLabel(source: EnvironmentItem["source"]) {
  if (source === "process_env") return "Process env";
  if (source === "platform_setting") return "Setting";
  if (source === "default") return "Defaut";
  return "Non defini";
}

export default function EnvironmentSettingsPage() {
  const [payload, setPayload] = useState<EnvironmentPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [requestingRestart, setRequestingRestart] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [restartReason, setRestartReason] = useState("");

  const fetchEnvironment = async () => {
    try {
      setLoading(true);
      const response = await api.get("/settings/environment");
      const data = response.data as EnvironmentPayload;
      setPayload(data);
      setDrafts(
        Object.fromEntries(
          (data.items || [])
            .filter((item) => item.editable)
            .map((item) => [item.key, item.value ?? ""]),
        ),
      );
      setRestartReason(data.restart?.reason || "");
    } catch {
      toast.error("Impossible de charger les variables d'environnement.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnvironment();
  }, []);

  const changedItems = useMemo(() => {
    if (!payload) return [];
    return payload.items.filter(
      (item) => item.editable && (drafts[item.key] ?? "") !== (item.value ?? ""),
    );
  }, [drafts, payload]);

  const saveChanges = async () => {
    if (!changedItems.length) {
      toast.info("Aucune modification a enregistrer.");
      return;
    }

    try {
      setSaving(true);
      await api.patch(
        "/settings/environment",
        changedItems.map((item) => ({
          key: item.key,
          value: drafts[item.key] ?? "",
        })),
      );
      toast.success("Variables d'environnement enregistrees.");
      fetchEnvironment();
    } catch {
      toast.error("Impossible d'enregistrer les variables.");
    } finally {
      setSaving(false);
    }
  };

  const requestRestart = async () => {
    try {
      setRequestingRestart(true);
      const response = await api.post("/settings/environment/restart-request", {
        reason: restartReason,
      });
      toast.success(response.data?.message || "Demande de redemarrage enregistree.");
      fetchEnvironment();
    } catch {
      toast.error("Impossible d'enregistrer la demande de redemarrage.");
    } finally {
      setRequestingRestart(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <Link href="/dashboard/settings" className="mb-3 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" />
            Retour aux parametres
          </Link>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <TerminalSquare className="text-indigo-600" />
            Variables d'environnement
          </h1>
          <p className="text-slate-500">
            Visualisez les variables systeme critiques et modifiez les surcharges runtime supportees via les settings plateforme.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={fetchEnvironment}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Actualiser
          </Button>
          <Button onClick={saveChanges} disabled={saving || !changedItems.length} className="bg-indigo-600 hover:bg-indigo-700">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enregistrer {changedItems.length ? `(${changedItems.length})` : ""}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Variables</p><p className="text-2xl font-black">{payload?.stats.total || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Editables</p><p className="text-2xl font-black text-emerald-600">{payload?.stats.editable || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Surchargees par env</p><p className="text-2xl font-black text-amber-600">{payload?.stats.lockedByProcessEnv || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Sensibles</p><p className="text-2xl font-black text-indigo-600">{payload?.stats.sensitive || 0}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Redemarrage des services</CardTitle>
          <CardDescription>
            Certaines variables systeme restent en lecture seule et demandent une intervention infrastructure pour etre appliquees.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            <div className="font-medium text-slate-900">
              {payload?.restart?.requestedAt
                ? `Derniere demande: ${new Date(payload.restart.requestedAt).toLocaleString("fr-FR")} par ${payload.restart.requestedBy || "N/A"}`
                : "Aucune demande de redemarrage enregistree."}
            </div>
            {payload?.restart?.reason ? (
              <div className="mt-2 text-slate-600">Motif: {payload.restart.reason}</div>
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="restart_reason">Motif</Label>
            <Textarea
              id="restart_reason"
              rows={3}
              value={restartReason}
              onChange={(e) => setRestartReason(e.target.value)}
              placeholder="Ex: rotation SMTP, changement de secrets, bascule Redis..."
            />
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={requestRestart} disabled={requestingRestart}>
              {requestingRestart && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enregistrer une demande de redemarrage
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Card>
          <CardContent className="flex h-40 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {(payload?.sections || []).map((section) => (
            <Card key={section.category}>
              <CardHeader>
                <CardTitle>{section.category}</CardTitle>
                <CardDescription>
                  {section.items.length} variable(s) dans cette categorie.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {section.items.map((item) => (
                  <div key={item.key} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{item.label}</span>
                          <Badge variant="outline">{sourceLabel(item.source)}</Badge>
                          {item.editable ? (
                            <Badge className="border-0 bg-emerald-100 text-emerald-700">Editable</Badge>
                          ) : (
                            <Badge className="border-0 bg-slate-200 text-slate-700">Lecture seule</Badge>
                          )}
                          {item.liveUpdate ? (
                            <Badge className="border-0 bg-blue-100 text-blue-700">Live update</Badge>
                          ) : null}
                          {item.lockedByProcessEnv ? (
                            <Badge className="border-0 bg-amber-100 text-amber-700">Process env prioritaire</Badge>
                          ) : null}
                          {item.sensitive ? (
                            <Badge className="border-0 bg-violet-100 text-violet-700">
                              <ShieldCheck className="mr-1 h-3 w-3" />
                              Sensible
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-sm text-slate-600">{item.description}</p>
                        <div className="text-xs text-slate-500">
                          Apercu: <span className="font-mono text-slate-700">{item.previewValue || "Non defini"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-2">
                      <Label htmlFor={`env-${item.key}`}>Valeur</Label>
                      <Input
                        id={`env-${item.key}`}
                        type={item.sensitive ? "password" : "text"}
                        value={item.editable ? drafts[item.key] ?? "" : item.previewValue || ""}
                        disabled={!item.editable}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.key]: e.target.value,
                          }))
                        }
                        placeholder={item.defaultValue || "Non defini"}
                      />
                      <div className="text-xs text-slate-500">
                        {item.settingKey ? `Setting: ${item.settingKey}` : "Variable systeme uniquement"}
                        {item.defaultValue ? ` • Defaut: ${item.defaultValue}` : ""}
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
