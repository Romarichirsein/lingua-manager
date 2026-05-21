"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Download, FileSignature, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { downloadPdf } from "@/lib/pdf-utils";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type StudentSummary = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
};

type StudentPrivacy = {
  studentId: string;
  isAnonymized: boolean;
  consentGranted: boolean | null;
  consentDate: string | null;
  consentSource: string | null;
  notes: string | null;
  anonymizedAt: string | null;
  anonymizedBy: string | null;
  anonymizationReason: string | null;
  exportCount: number;
  lastExportedAt: string | null;
  enrollmentsCount: number;
  paymentsCount: number;
  documentsCount: number;
};

function formatValue(value?: string | null) {
  return value ? new Date(value).toLocaleString("fr-FR") : "Non renseigne";
}

export default function StudentPrivacyPage() {
  const params = useParams();
  const id = params.id as string;
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [student, setStudent] = useState<StudentSummary | null>(null);
  const [privacy, setPrivacy] = useState<StudentPrivacy | null>(null);

  const canEdit = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";
  const canAnonymize = user?.role === "SCHOOL_ADMIN";

  const loadData = async () => {
    try {
      setLoading(true);
      const [studentRes, privacyRes] = await Promise.all([
        api.get(`/students/${id}`),
        api.get(`/students/${id}/privacy`),
      ]);
      setStudent(studentRes.data);
      setPrivacy(privacyRes.data);
    } catch (error) {
      toast.error("Impossible de charger les informations de confidentialite.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleExport = async () => {
    if (!student) return;
    try {
      toast.loading("Generation de l'export donnees...", { id: "privacy-export" });
      await downloadPdf(`/students/${student.id}/privacy/export/pdf`, `export-donnees-${student.id}.pdf`);
      await loadData();
      toast.success("Export telecharge.", { id: "privacy-export" });
    } catch (error) {
      toast.error("Export impossible.", { id: "privacy-export" });
    }
  };

  const handleConsent = async (consentGranted: boolean) => {
    if (!student || !canEdit) return;
    const notes = window.prompt(
      consentGranted
        ? "Note optionnelle sur le consentement"
        : "Raison ou note sur le retrait du consentement",
      privacy?.notes || "",
    );
    if (notes === null) return;

    try {
      const res = await api.patch(`/students/${student.id}/privacy`, {
        consentGranted,
        consentSource: "MANUAL_UI",
        notes,
      });
      setPrivacy(res.data);
      toast.success(consentGranted ? "Consentement mis a jour." : "Consentement retire.");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Mise a jour impossible.");
    }
  };

  const handleAnonymize = async () => {
    if (!student || !canAnonymize) return;
    const reason = window.prompt("Raison d'anonymisation (10 caracteres minimum)");
    if (!reason) return;
    if (reason.trim().length < 10) {
      toast.error("La raison doit contenir au moins 10 caracteres.");
      return;
    }
    const confirmation = window.prompt("Tapez ANONYMISER pour confirmer");
    if (confirmation !== "ANONYMISER") {
      toast.error("Confirmation incorrecte.");
      return;
    }

    try {
      await api.post(`/students/${student.id}/anonymize`, { reason: reason.trim() });
      toast.success("Eleve anonymise.");
      await loadData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Anonymisation impossible.");
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (!student || !privacy) {
    return <div className="p-6 text-sm text-slate-500">Fiche confidentialite introuvable.</div>;
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/dashboard/students/${student.id}`}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <FileSignature className="h-5 w-5 text-violet-600" /> Confidentialite eleve
            </h1>
            <p className="text-sm text-slate-500">{student.name}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" /> Exporter donnees
          </Button>
          {canEdit ? (
            <Button variant="outline" onClick={() => handleConsent(!(privacy.consentGranted === true))}>
              <CheckCircle2 className="mr-2 h-4 w-4" />
              {privacy.consentGranted ? "Retirer consentement" : "Marquer consentement"}
            </Button>
          ) : null}
          {canAnonymize && !privacy.isAnonymized ? (
            <Button variant="outline" className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700" onClick={handleAnonymize}>
              <XCircle className="mr-2 h-4 w-4" /> Anonymiser
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Consentement</p><p className="mt-2 text-lg font-bold">{privacy.consentGranted === null ? "Non renseigne" : privacy.consentGranted ? "Accorde" : "Retire"}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Exports</p><p className="mt-2 text-lg font-bold">{privacy.exportCount}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Documents lies</p><p className="mt-2 text-lg font-bold">{privacy.documentsCount}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Statut privacy</p><p className="mt-2 text-lg font-bold">{privacy.isAnonymized ? "Anonymise" : "Actif"}</p></CardContent></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr,0.9fr]">
        <Card>
          <CardHeader>
            <CardTitle>Etat de confidentialite</CardTitle>
            <CardDescription>Donnees de consentement et historique privacy.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-slate-600">
            <div className="flex items-center justify-between gap-3"><span>Eleve</span><strong className="text-slate-900">{student.name}</strong></div>
            <div className="flex items-center justify-between gap-3"><span>Email</span><strong className="text-slate-900">{student.email || "-"}</strong></div>
            <div className="flex items-center justify-between gap-3"><span>Telephone</span><strong className="text-slate-900">{student.phone || "-"}</strong></div>
            <div className="flex items-center justify-between gap-3"><span>Consentement</span><Badge variant="outline" className={privacy.consentGranted ? "border-0 bg-emerald-100 text-emerald-700" : privacy.consentGranted === false ? "border-0 bg-red-100 text-red-700" : "border-0 bg-slate-100 text-slate-700"}>{privacy.consentGranted === null ? "INCONNU" : privacy.consentGranted ? "ACCORDE" : "RETIRE"}</Badge></div>
            <div className="flex items-center justify-between gap-3"><span>Date consentement</span><strong className="text-slate-900">{formatValue(privacy.consentDate)}</strong></div>
            <div className="flex items-center justify-between gap-3"><span>Source</span><strong className="text-slate-900">{privacy.consentSource || "-"}</strong></div>
            <div className="flex items-center justify-between gap-3"><span>Dernier export</span><strong className="text-slate-900">{formatValue(privacy.lastExportedAt)}</strong></div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Notes privacy</p>
              <p className="mt-2 text-sm text-slate-700">{privacy.notes || "Aucune note."}</p>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Portee de l'export</CardTitle>
              <CardDescription>Le PDF genere regroupe les donnees personnelles et l'historique metier disponible.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between"><span>Inscriptions</span><strong className="text-slate-900">{privacy.enrollmentsCount}</strong></div>
              <div className="flex items-center justify-between"><span>Paiements</span><strong className="text-slate-900">{privacy.paymentsCount}</strong></div>
              <div className="flex items-center justify-between"><span>Documents</span><strong className="text-slate-900">{privacy.documentsCount}</strong></div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                L'export contient l'identite eleve, les inscriptions, les paiements, les documents generes et un extrait du journal d'activite.
              </div>
            </CardContent>
          </Card>

          <Card className={privacy.isAnonymized ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50"}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className={`h-4 w-4 ${privacy.isAnonymized ? "text-amber-600" : "text-red-600"}`} />
                Anonymisation
              </CardTitle>
              <CardDescription>
                L'anonymisation conserve l'historique metier mais retire les donnees personnelles du profil.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {privacy.isAnonymized ? (
                <>
                  <p className="text-amber-800">Eleve deja anonymise.</p>
                  <p className="text-amber-700">Date: {formatValue(privacy.anonymizedAt)}</p>
                  <p className="text-amber-700">Par: {privacy.anonymizedBy || "-"}</p>
                  <p className="text-amber-700">Raison: {privacy.anonymizationReason || "-"}</p>
                </>
              ) : (
                <>
                  <p className="text-red-700">
                    Action irreversible sur les donnees personnelles visibles depuis la fiche eleve.
                  </p>
                  <p className="text-red-700">
                    Les inscriptions, paiements et documents restent conserves pour la tracabilite.
                  </p>
                  {canAnonymize ? (
                    <Button variant="outline" className="border-red-200 text-red-600 hover:bg-red-100 hover:text-red-700" onClick={handleAnonymize}>
                      <XCircle className="mr-2 h-4 w-4" /> Anonymiser maintenant
                    </Button>
                  ) : (
                    <p className="text-slate-600">Reserve a l'administrateur ecole.</p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
