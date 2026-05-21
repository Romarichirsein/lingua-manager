"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  FileArchive,
  FileBarChart,
  FileText,
  GraduationCap,
  Loader2,
  School,
  Shield,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

type ExportItem = {
  id: string;
  title: string;
  description: string;
  endpoint: string;
  filename: string;
  format: "csv" | "pdf";
  roles: string[];
  icon: typeof Users;
  schoolScoped?: boolean;
};

const EXPORT_ITEMS: ExportItem[] = [
  {
    id: "students",
    title: "Eleves",
    description: "Liste complete des eleves de l ecole.",
    endpoint: "/exports/school/students/csv",
    filename: "eleves",
    format: "csv",
    roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"],
    icon: Users,
    schoolScoped: true,
  },
  {
    id: "teachers",
    title: "Enseignants",
    description: "Equipe pedagogique, langues, niveaux et statistiques.",
    endpoint: "/exports/school/teachers/csv",
    filename: "enseignants",
    format: "csv",
    roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"],
    icon: GraduationCap,
    schoolScoped: true,
  },
  {
    id: "enrollments",
    title: "Inscriptions",
    description: "Parcours complet des inscriptions et soldes.",
    endpoint: "/exports/school/enrollments/csv",
    filename: "inscriptions",
    format: "csv",
    roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"],
    icon: BookOpen,
    schoolScoped: true,
  },
  {
    id: "payments",
    title: "Paiements",
    description: "Historique financier detaille avec methodes et statuts.",
    endpoint: "/exports/school/payments/csv",
    filename: "paiements",
    format: "csv",
    roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"],
    icon: CreditCard,
    schoolScoped: true,
  },
  {
    id: "documents",
    title: "Documents",
    description: "Certificats, attestations, versions et compteurs.",
    endpoint: "/exports/school/documents/csv",
    filename: "documents",
    format: "csv",
    roles: ["SCHOOL_ADMIN", "SECRETARY", "READER"],
    icon: FileText,
    schoolScoped: true,
  },
  {
    id: "school-report",
    title: "Rapport ecole",
    description: "Synthese PDF des performances de l etablissement.",
    endpoint: "",
    filename: "rapport_ecole",
    format: "pdf",
    roles: ["SCHOOL_ADMIN"],
    icon: FileBarChart,
  },
  {
    id: "school-audit",
    title: "Audit ecole",
    description: "Trace des actions administratives de l ecole.",
    endpoint: "",
    filename: "audit_ecole",
    format: "csv",
    roles: ["SCHOOL_ADMIN"],
    icon: Shield,
  },
  {
    id: "schools",
    title: "Ecoles",
    description: "Portefeuille des ecoles et abonnements plateforme.",
    endpoint: "/exports/schools/csv",
    filename: "ecoles",
    format: "csv",
    roles: ["SUPER_ADMIN"],
    icon: School,
  },
  {
    id: "transactions",
    title: "Transactions",
    description: "Transactions plateforme et paiements recus.",
    endpoint: "/exports/transactions/csv",
    filename: "transactions",
    format: "csv",
    roles: ["SUPER_ADMIN"],
    icon: CreditCard,
  },
  {
    id: "subscriptions",
    title: "Abonnements",
    description: "Etat des plans, expirations et revenus recurrents.",
    endpoint: "/exports/subscriptions/csv",
    filename: "abonnements",
    format: "csv",
    roles: ["SUPER_ADMIN"],
    icon: FileBarChart,
  },
  {
    id: "revenue",
    title: "Rapport revenus",
    description: "Rapport PDF financier agrege de la plateforme.",
    endpoint: "/exports/revenue/pdf",
    filename: "rapport_revenus",
    format: "pdf",
    roles: ["SUPER_ADMIN"],
    icon: FileBarChart,
  },
];

function saveBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function ExportCenterPage() {
  const user = useAuthStore((state) => state.user);
  const schoolId = user?.schoolId;
  const [selected, setSelected] = useState<string[]>([]);
  const [downloadingIds, setDownloadingIds] = useState<string[]>([]);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const availableExports = useMemo(
    () =>
      EXPORT_ITEMS.filter((item) => item.roles.includes(user?.role || "")).map((item) => {
        if (item.id === "school-report" && schoolId) {
          return {
            ...item,
            endpoint: `/exports/schools/${schoolId}/pdf`,
          };
        }

        if (item.id === "school-audit" && schoolId) {
          return {
            ...item,
            endpoint: `/exports/schools/${schoolId}/audit/csv`,
          };
        }

        return item;
      }),
    [schoolId, user?.role],
  );

  const toggleItem = (id: string, checked: boolean) => {
    setSelected((current) =>
      checked ? [...new Set([...current, id])] : current.filter((value) => value !== id),
    );
  };

  const handleDownloadOne = async (item: ExportItem) => {
    setDownloadingIds((current) => [...current, item.id]);

    try {
      const response = await api.get(item.endpoint, {
        responseType: "blob",
        params: item.schoolScoped && schoolId ? { schoolId } : undefined,
      });

      const extension = item.format;
      const mimeType =
        extension === "pdf" ? "application/pdf" : "text/csv;charset=utf-8;";

      saveBlob(
        new Blob([response.data], { type: mimeType }),
        `${item.filename}_${new Date().toISOString().split("T")[0]}.${extension}`,
      );
      toast.success(`${item.title} telecharge.`);
    } catch (error) {
      console.error("Erreur export", error);
      toast.error(`Echec de l export ${item.title}.`);
      throw error;
    } finally {
      setDownloadingIds((current) => current.filter((value) => value !== item.id));
    }
  };

  const handleDownloadSelection = async () => {
    const queue = availableExports.filter((item) => selected.includes(item.id));

    if (!queue.length) {
      toast.error("Selectionnez au moins un export.");
      return;
    }

    for (const item of queue) {
      try {
        await handleDownloadOne(item);
      } catch {}
    }

    toast.success(`${queue.length} export(s) telecharge(s).`);
  };

  const handleDownloadZip = async () => {
    const queue = availableExports.filter((item) => selected.includes(item.id));

    if (!queue.length) {
      toast.error("Selectionnez au moins un export.");
      return;
    }

    setDownloadingZip(true);
    try {
      const endpoint =
        user?.role === "SUPER_ADMIN"
          ? "/exports/platform/bulk/zip"
          : "/exports/school/bulk/zip";

      const response = await api.post(
        endpoint,
        { items: queue.map((item) => item.id) },
        { responseType: "blob" },
      );

      saveBlob(
        new Blob([response.data], { type: "application/zip" }),
        `exports_${new Date().toISOString().split("T")[0]}.zip`,
      );

      toast.success(`ZIP genere avec ${queue.length} export(s).`);
    } catch (error) {
      console.error("Erreur export ZIP", error);
      toast.error("Impossible de generer le ZIP.");
    } finally {
      setDownloadingZip(false);
    }
  };

  const allSelected =
    availableExports.length > 0 && selected.length === availableExports.length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Export multi-entites</h1>
          <p className="mt-1 text-slate-500">
            Centralisez les exports utiles de votre espace et lancez plusieurs
            telechargements en une seule action.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="border-slate-200 bg-white px-3 py-1.5">
            {selected.length} selectionne(s)
          </Badge>
          <Button
            variant="outline"
            onClick={() =>
              setSelected(allSelected ? [] : availableExports.map((item) => item.id))
            }
          >
            {allSelected ? "Tout deseletionner" : "Tout selectionner"}
          </Button>
          <Button
            className="bg-indigo-600 hover:bg-indigo-700"
            onClick={handleDownloadSelection}
            disabled={!selected.length || downloadingIds.length > 0}
          >
            {downloadingIds.length > 0 ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Telecharger la selection
          </Button>
          <Button
            variant="outline"
            onClick={handleDownloadZip}
            disabled={!selected.length || downloadingIds.length > 0 || downloadingZip}
          >
            {downloadingZip ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileArchive className="mr-2 h-4 w-4" />
            )}
            Telecharger ZIP
          </Button>
        </div>
      </div>

      <Card className="border-blue-100 bg-blue-50">
        <CardContent className="flex items-start gap-3 p-5 text-sm text-blue-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            Les exports CSV sont produits en UTF-8 avec BOM pour Excel. Les PDF sont
            generes a la demande. La selection peut etre telechargee soit en fichiers
            separes, soit sous forme d un ZIP unique.
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {availableExports.map((item) => {
          const selectedItem = selected.includes(item.id);
          const loading = downloadingIds.includes(item.id);

          return (
            <Card
              key={item.id}
              className={`border transition-colors ${
                selectedItem ? "border-indigo-200 bg-indigo-50/40" : "border-slate-200"
              }`}
            >
              <CardHeader className="pb-3">
                <CardTitle className="flex items-start justify-between gap-4 text-base">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-white p-3 text-indigo-600 shadow-sm">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div>{item.title}</div>
                      <div className="mt-1 text-sm font-normal text-slate-500">
                        {item.description}
                      </div>
                    </div>
                  </div>
                  <Switch
                    checked={selectedItem}
                    onCheckedChange={(checked) => toggleItem(item.id, checked)}
                  />
                </CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between">
                <Badge variant="outline" className="border-slate-200 bg-white">
                  {item.format.toUpperCase()}
                </Badge>
                <Button
                  variant="outline"
                  onClick={() => handleDownloadOne(item)}
                  disabled={loading}
                >
                  {loading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="mr-2 h-4 w-4" />
                  )}
                  Telecharger
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
