"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Download,
  Eye,
  FileText,
  Mail,
  PencilLine,
  Printer,
  RefreshCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import api, { getApiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { downloadPdf, openPdfInNewTab } from "@/lib/pdf-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

type AuditItem = {
  id: string;
  action: string;
  userEmail?: string | null;
  createdAt: string;
};

type SendHistoryItem = {
  id: string;
  channel: "EMAIL";
  recipients: string[];
  subject: string;
  message?: string | null;
  sentAt: string;
  sentByEmail?: string | null;
  status: "SIMULATED";
};

type DocumentDetails = {
  id: string;
  number: string;
  type: "CERTIFICATE" | "ATTESTATION";
  studentName: string;
  language: string;
  level: string;
  sessionName?: string | null;
  issueDate: string;
  generatedAt: string;
  generatedByEmail?: string | null;
  comment?: string | null;
  teacherName?: string | null;
  enrollmentStatus: string;
  paymentStatus: string;
  issuePlace?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  status: "GENERATED" | "SENT";
  downloadCount: number;
  printCount: number;
  verificationCount: number;
  sentCount: number;
  lastSentAt?: string | null;
  lastSentByEmail?: string | null;
  lastSentRecipients?: string[];
  lastRegeneratedAt?: string | null;
  verifyUrl: string;
  previewUrl: string;
  size?: number | null;
  sentHistory: SendHistoryItem[];
  audit: AuditItem[];
};

type MetadataFormState = {
  issueDate: string;
  issuePlace: string;
  signatoryName: string;
  signatoryTitle: string;
  comment: string;
};

type SendFormState = {
  recipients: string;
  subject: string;
  message: string;
};

export default function DocumentDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const { user } = useAuthStore();
  const schoolId = user?.schoolId;
  const canManage = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";
  const canDelete = user?.role === "SCHOOL_ADMIN";
  const [document, setDocument] = useState<DocumentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [metadataForm, setMetadataForm] = useState<MetadataFormState>({
    issueDate: "",
    issuePlace: "",
    signatoryName: "",
    signatoryTitle: "",
    comment: "",
  });
  const [sendForm, setSendForm] = useState<SendFormState>({
    recipients: "",
    subject: "",
    message: "",
  });

  const fetchDocument = async () => {
    if (!schoolId) return;

    try {
      setLoading(true);
      const response = await api.get(`/schools/${schoolId}/generated-documents/${id}`);
      const payload = response.data as DocumentDetails;
      setDocument(payload);
      setMetadataForm({
        issueDate: payload.issueDate ? payload.issueDate.split("T")[0] : "",
        issuePlace: payload.issuePlace || "",
        signatoryName: payload.signatoryName || "",
        signatoryTitle: payload.signatoryTitle || "",
        comment: payload.comment || "",
      });
      setSendForm({
        recipients: (payload.lastSentRecipients || []).join(", "),
        subject:
          payload.sentHistory?.[payload.sentHistory.length - 1]?.subject ||
          `${payload.type === "CERTIFICATE" ? "Certificat" : "Attestation"} ${payload.number}`,
        message: payload.sentHistory?.[payload.sentHistory.length - 1]?.message || "",
      });
    } catch (error) {
      console.warn("Erreur chargement document:", error);
      toast.error("Impossible de charger ce document.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocument();
  }, [id, schoolId]);

  const withBusy = async (key: string, action: () => Promise<void>) => {
    try {
      setBusyAction(key);
      await action();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    if (!schoolId || !document) return;

    await withBusy("download", async () => {
      try {
        await downloadPdf(
          `/schools/${schoolId}/generated-documents/${document.id}/download`,
          `${document.number}.pdf`,
        );
        await fetchDocument();
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Telechargement impossible."));
      }
    });
  };

  const handlePreview = async () => {
    if (!schoolId || !document) return;

    await withBusy("preview", async () => {
      try {
        await openPdfInNewTab(`/schools/${schoolId}/generated-documents/${document.id}/download`);
        await fetchDocument();
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Ouverture impossible."));
      }
    });
  };

  const handlePrint = async () => {
    if (!schoolId || !document) return;

    await withBusy("print", async () => {
      try {
        await api.post(`/schools/${schoolId}/generated-documents/${document.id}/mark-printed`);
        await openPdfInNewTab(`/schools/${schoolId}/generated-documents/${document.id}/download`);
        await fetchDocument();
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Impression impossible."));
      }
    });
  };

  const handleSend = async () => {
    if (!schoolId || !document) return;

    const recipients = sendForm.recipients
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    await withBusy("send", async () => {
      try {
        await api.post(`/schools/${schoolId}/generated-documents/${document.id}/send`, {
          recipients,
          subject: sendForm.subject,
          message: sendForm.message,
        });
        toast.success("Envoi journalise.");
        await fetchDocument();
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Envoi impossible."));
      }
    });
  };

  const handleMetadataSave = async () => {
    if (!schoolId || !document) return;

    await withBusy("metadata", async () => {
      try {
        await api.patch(`/schools/${schoolId}/generated-documents/${document.id}/metadata`, {
          issueDate: metadataForm.issueDate || undefined,
          issuePlace: metadataForm.issuePlace || undefined,
          signatoryName: metadataForm.signatoryName || undefined,
          signatoryTitle: metadataForm.signatoryTitle || undefined,
          comment: metadataForm.comment || undefined,
        });
        toast.success("Metadonnees mises a jour.");
        await fetchDocument();
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Mise a jour impossible."));
      }
    });
  };

  const handleRegenerate = async () => {
    if (!schoolId || !document) return;

    await withBusy("regenerate", async () => {
      try {
        await api.post(`/schools/${schoolId}/generated-documents/${document.id}/regenerate`);
        toast.success("Document regenere.");
        await fetchDocument();
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Regeneration impossible."));
      }
    });
  };

  const handleDelete = async () => {
    if (!schoolId || !document) return;
    if (!window.confirm(`Supprimer definitivement ${document.number} ?`)) {
      return;
    }

    await withBusy("delete", async () => {
      try {
        await api.delete(`/schools/${schoolId}/generated-documents/${document.id}`);
        toast.success("Document supprime.");
        router.push("/dashboard/documents");
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Suppression impossible."));
      }
    });
  };

  if (!schoolId) {
    return <div className="p-6 text-sm text-slate-500">Aucune ecole chargee.</div>;
  }

  if (loading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!document) {
    return <div className="p-6 text-sm text-slate-500">Document introuvable.</div>;
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <Link href="/dashboard/documents" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-4 w-4" /> Retour aux documents
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-slate-900">{document.number}</h1>
            <Badge variant="outline">
              {document.type === "CERTIFICATE" ? "Certificat" : "Attestation"}
            </Badge>
            <Badge variant={document.status === "SENT" ? "default" : "secondary"}>
              {document.status === "SENT" ? "Envoye" : "Genere"}
            </Badge>
          </div>
          <p className="text-sm text-slate-500">
            Document genere pour {document.studentName} le {new Date(document.issueDate).toLocaleDateString("fr-FR")}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleDownload} disabled={busyAction !== null}>
            <Download className="mr-2 h-4 w-4" /> Telecharger
          </Button>
          <Button variant="outline" onClick={handlePreview} disabled={busyAction !== null}>
            <Eye className="mr-2 h-4 w-4" /> Apercu
          </Button>
          <Button variant="outline" onClick={handlePrint} disabled={busyAction !== null}>
            <Printer className="mr-2 h-4 w-4" /> Imprimer
          </Button>
          {canManage ? (
            <>
              <Button variant="outline" onClick={handleSend} disabled={busyAction !== null}>
                <Mail className="mr-2 h-4 w-4" /> Envoyer
              </Button>
              <Button variant="outline" onClick={handleRegenerate} disabled={busyAction !== null}>
                <RefreshCcw className="mr-2 h-4 w-4" /> Regenerer
              </Button>
            </>
          ) : null}
          {canDelete ? (
            <Button variant="destructive" onClick={handleDelete} disabled={busyAction !== null}>
              <Trash2 className="mr-2 h-4 w-4" /> Supprimer
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <MetricCard title="Telechargements" value={document.downloadCount} />
        <MetricCard title="Impressions" value={document.printCount} />
        <MetricCard title="Verifications" value={document.verificationCount} />
        <MetricCard title="Envois" value={document.sentCount} />
        <MetricCard title="Taille" value={document.size ? `${Math.round(document.size / 1024)} KB` : "N/A"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="border-slate-200 shadow-sm lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-indigo-600" /> Resume du document
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <InfoLine label="Eleve" value={document.studentName} />
            <InfoLine label="Formation" value={`${document.language} ${document.level}`} />
            <InfoLine label="Session" value={document.sessionName || "Session standard"} />
            <InfoLine label="Enseignant" value={document.teacherName || "Non assigne"} />
            <InfoLine label="Statut inscription" value={document.enrollmentStatus} />
            <InfoLine label="Paiement" value={document.paymentStatus} />
            <InfoLine label="Date emission" value={new Date(document.issueDate).toLocaleDateString("fr-FR")} />
            <InfoLine label="Lieu emission" value={document.issuePlace || "N/A"} />
            <InfoLine label="Signataire" value={document.signatoryName || "N/A"} />
            <InfoLine label="Fonction" value={document.signatoryTitle || "N/A"} />
            <InfoLine label="Genere par" value={document.generatedByEmail || "Systeme"} />
            <InfoLine label="Genere le" value={new Date(document.generatedAt).toLocaleString("fr-FR")} />
            <InfoLine label="Dernier envoi" value={document.lastSentAt ? new Date(document.lastSentAt).toLocaleString("fr-FR") : "Aucun"} />
            <InfoLine label="Derniere regeneration" value={document.lastRegeneratedAt ? new Date(document.lastRegeneratedAt).toLocaleString("fr-FR") : "Aucune"} />
            <InfoLine label="Verification publique" value={document.verifyUrl} />
            {document.comment ? <InfoLine label="Commentaire" value={document.comment} /> : null}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Audit recent
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {document.audit.length === 0 ? (
              <p className="text-sm text-slate-500">Aucune entree d'audit disponible.</p>
            ) : (
              document.audit.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="text-sm font-semibold text-slate-900">{item.action}</div>
                  <div className="mt-1 text-xs text-slate-500">{item.userEmail || "Systeme"}</div>
                  <div className="text-xs text-slate-400">
                    {new Date(item.createdAt).toLocaleString("fr-FR")}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {canManage ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <PencilLine className="h-4 w-4 text-indigo-600" /> Metadonnees
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="issueDate">Date emission</Label>
                  <Input
                    id="issueDate"
                    type="date"
                    value={metadataForm.issueDate}
                    onChange={(event) =>
                      setMetadataForm((current) => ({ ...current, issueDate: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="issuePlace">Lieu emission</Label>
                  <Input
                    id="issuePlace"
                    value={metadataForm.issuePlace}
                    onChange={(event) =>
                      setMetadataForm((current) => ({ ...current, issuePlace: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signatoryName">Signataire</Label>
                  <Input
                    id="signatoryName"
                    value={metadataForm.signatoryName}
                    onChange={(event) =>
                      setMetadataForm((current) => ({ ...current, signatoryName: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signatoryTitle">Fonction</Label>
                  <Input
                    id="signatoryTitle"
                    value={metadataForm.signatoryTitle}
                    onChange={(event) =>
                      setMetadataForm((current) => ({ ...current, signatoryTitle: event.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="comment">Commentaire</Label>
                <Textarea
                  id="comment"
                  rows={4}
                  value={metadataForm.comment}
                  onChange={(event) =>
                    setMetadataForm((current) => ({ ...current, comment: event.target.value }))
                  }
                />
              </div>
              <div className="flex justify-end">
                <Button onClick={handleMetadataSave} disabled={busyAction !== null} className="bg-indigo-600 hover:bg-indigo-700">
                  Enregistrer et regenerer
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Mail className="h-4 w-4 text-indigo-600" /> Envoi document
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="recipients">Destinataires</Label>
                <Input
                  id="recipients"
                  value={sendForm.recipients}
                  onChange={(event) =>
                    setSendForm((current) => ({ ...current, recipients: event.target.value }))
                  }
                  placeholder="email1@example.com, email2@example.com"
                />
                <p className="text-xs text-slate-500">
                  L&apos;email de l&apos;eleve est ajoute automatiquement s&apos;il existe.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="subject">Sujet</Label>
                <Input
                  id="subject"
                  value={sendForm.subject}
                  onChange={(event) =>
                    setSendForm((current) => ({ ...current, subject: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="message">Message</Label>
                <Textarea
                  id="message"
                  rows={5}
                  value={sendForm.message}
                  onChange={(event) =>
                    setSendForm((current) => ({ ...current, message: event.target.value }))
                  }
                />
              </div>
              <div className="flex justify-end">
                <Button onClick={handleSend} disabled={busyAction !== null} className="bg-indigo-600 hover:bg-indigo-700">
                  Envoyer
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Historique des envois</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {document.sentHistory?.length ? (
            document.sentHistory
              .slice()
              .reverse()
              .map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
                    <p className="font-medium text-slate-900">{item.subject}</p>
                    <Badge variant="outline">{item.status}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {item.recipients.join(", ")}
                  </p>
                  {item.message ? (
                    <p className="mt-2 text-sm text-slate-500">{item.message}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-slate-400">
                    {new Date(item.sentAt).toLocaleString("fr-FR")} par {item.sentByEmail || "Systeme"}
                  </p>
                </div>
              ))
          ) : (
            <p className="text-sm text-slate-500">Aucun envoi journalise pour ce document.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({ title, value }: { title: string; value: string | number }) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</p>
        <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
      </CardContent>
    </Card>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="break-words text-sm text-slate-800">{value}</p>
    </div>
  );
}
