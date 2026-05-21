"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type BulkImportDuplicateMode = "skip" | "update";

type ImportRow = {
  name?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  gender?: string;
  birthDate?: string;
  parentName?: string;
  parentPhone?: string;
  address?: string;
  teacher?: string;
  status?: string;
};

type BulkImportReportRow = {
  index: number;
  status: "CREATED" | "UPDATED" | "SKIPPED" | "ERROR";
  name: string;
  email: string;
  phone: string;
  reason: string;
};

type BulkImportResult = {
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  duplicateMode: BulkImportDuplicateMode;
  reportRows: BulkImportReportRow[];
  summary?: {
    total: number;
    created: number;
    updated: number;
    skipped: number;
  };
  errors?: Array<{ row?: unknown; reason?: string }>;
};

type BulkImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

const TEMPLATE_ROWS: ImportRow[] = [
  {
    firstName: "Jean",
    lastName: "Kamga",
    name: "Jean Kamga",
    email: "jean.kamga@email.cm",
    phone: "+237677123456",
    gender: "M",
    birthDate: "2001-05-10",
    parentName: "Paul Kamga",
    parentPhone: "+237699000111",
    address: "Bastos, Yaounde",
    teacher: "Mme Dupont",
    status: "ACTIVE",
  },
  {
    firstName: "Sophie",
    lastName: "Nana",
    name: "Sophie Nana",
    email: "sophie.nana@email.cm",
    phone: "+237698222333",
    gender: "F",
    birthDate: "1999-11-21",
    parentName: "",
    parentPhone: "",
    address: "Bonapriso, Douala",
    teacher: "M. Schmidt",
    status: "ACTIVE",
  },
];

const HEADER_ALIASES: Record<string, keyof ImportRow> = {
  nom: "name",
  nomcomplet: "name",
  fullname: "name",
  studentname: "name",
  name: "name",
  prenom: "firstName",
  firstname: "firstName",
  first: "firstName",
  nomdefamille: "lastName",
  lastname: "lastName",
  surname: "lastName",
  last: "lastName",
  email: "email",
  mail: "email",
  telephone: "phone",
  tel: "phone",
  phone: "phone",
  mobile: "phone",
  genre: "gender",
  sexe: "gender",
  gender: "gender",
  datenaissance: "birthDate",
  datedenaissance: "birthDate",
  birthdate: "birthDate",
  dob: "birthDate",
  parent: "parentName",
  parentname: "parentName",
  tuteur: "parentName",
  nomparent: "parentName",
  telephoneparent: "parentPhone",
  parentphone: "parentPhone",
  phoneparent: "parentPhone",
  parenttel: "parentPhone",
  adresse: "address",
  address: "address",
  enseignant: "teacher",
  teacher: "teacher",
  statut: "status",
  status: "status",
};

function normalizeHeader(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

function normalizeCell(value: unknown) {
  const text = String(value ?? "").trim();
  return text.length > 0 ? text : undefined;
}

function normalizeGender(value?: string) {
  const normalized = normalizeHeader(value || "");
  if (!normalized) return undefined;
  if (normalized === "m" || normalized === "masculin" || normalized === "masculinh") {
    return "M";
  }
  if (normalized === "f" || normalized === "feminin" || normalized === "femininh") {
    return "F";
  }
  return value;
}

function normalizeStatus(value?: string) {
  const normalized = normalizeHeader(value || "");
  if (!normalized) return undefined;
  if (normalized === "active" || normalized === "actif") return "ACTIVE";
  if (normalized === "inactive" || normalized === "archive" || normalized === "inactif") {
    return "INACTIVE";
  }
  return value?.toUpperCase();
}

function detectDelimiter(rawText: string) {
  const text = rawText.replace(/^\uFEFF/, "");
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0) || "";

  const candidates = [",", ";", "\t"];
  return candidates.reduce(
    (best, candidate) => {
      const score = (firstLine.match(new RegExp(candidate === "\t" ? "\\t" : `\\${candidate}`, "g")) || [])
        .length;
      return score > best.score ? { delimiter: candidate, score } : best;
    },
    { delimiter: ",", score: -1 },
  ).delimiter;
}

function parseDelimitedText(rawText: string, delimiter: string) {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const nextChar = text[index + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && char === delimiter) {
      row.push(current);
      current = "";
      continue;
    }

    if (!inQuotes && (char === "\n" || char === "\r")) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }
      row.push(current);
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      current = "";
      continue;
    }

    current += char;
  }

  row.push(current);
  if (row.some((cell) => cell.trim().length > 0)) {
    rows.push(row);
  }

  return rows;
}

function toCanonicalRows(rows: string[][]) {
  if (!rows.length) {
    return { columns: [] as string[], data: [] as ImportRow[] };
  }

  const headers = rows[0].map((header) => HEADER_ALIASES[normalizeHeader(header)] || "");
  const data = rows.slice(1).map((cells) => {
    const record: ImportRow = {};
    headers.forEach((header, index) => {
      if (!header) return;
      const value = normalizeCell(cells[index]);
      if (!value) return;

      if (header === "gender") {
        record.gender = normalizeGender(value);
        return;
      }

      if (header === "status") {
        record.status = normalizeStatus(value);
        return;
      }

      record[header] = value;
    });

    if (!record.name && (record.firstName || record.lastName)) {
      record.name = `${record.firstName || ""} ${record.lastName || ""}`.trim();
    }

    return record;
  });

  return {
    columns: headers.filter(Boolean),
    data: data.filter((record) => Object.values(record).some(Boolean)),
  };
}

function escapeCsvValue(value: unknown) {
  const text = String(value ?? "");
  if (text.includes('"') || text.includes(",") || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob(["\uFEFF" + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function buildCsv(headers: string[], rows: Array<Record<string, unknown>>) {
  const body = rows.map((row) => headers.map((header) => escapeCsvValue(row[header])).join(","));
  return [headers.join(","), ...body].join("\r\n");
}

export function BulkImportDialog({
  open,
  onOpenChange,
  onSuccess,
}: BulkImportDialogProps) {
  const [duplicateMode, setDuplicateMode] = useState<BulkImportDuplicateMode>("skip");
  const [fileName, setFileName] = useState("");
  const [delimiter, setDelimiter] = useState(",");
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkImportResult | null>(null);

  useEffect(() => {
    if (!open) {
      setDuplicateMode("skip");
      setFileName("");
      setDelimiter(",");
      setColumns([]);
      setRows([]);
      setImporting(false);
      setParseError(null);
      setResult(null);
    }
  }, [open]);

  const previewRows = useMemo(() => rows.slice(0, 5), [rows]);

  const handleTemplateDownload = () => {
    const headers = [
      "firstName",
      "lastName",
      "name",
      "email",
      "phone",
      "gender",
      "birthDate",
      "parentName",
      "parentPhone",
      "address",
      "teacher",
      "status",
    ];
    const csv = buildCsv(headers, TEMPLATE_ROWS as Array<Record<string, unknown>>);
    downloadTextFile(csv, "modele-import-eleves.csv", "text/csv;charset=utf-8;");
  };

  const handleReportDownload = () => {
    if (!result?.reportRows?.length) return;
    const headers = ["index", "status", "name", "email", "phone", "reason"];
    const csv = buildCsv(
      headers,
      result.reportRows.map((row) => ({
        index: row.index,
        status: row.status,
        name: row.name,
        email: row.email,
        phone: row.phone,
        reason: row.reason,
      })),
    );
    downloadTextFile(csv, "rapport-import-eleves.csv", "text/csv;charset=utf-8;");
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const nextDelimiter = detectDelimiter(text);
      const parsedRows = parseDelimitedText(text, nextDelimiter);
      const canonical = toCanonicalRows(parsedRows);

      if (!canonical.columns.length) {
        throw new Error("Aucune colonne reconnue. Utilisez le modele CSV fourni.");
      }

      if (!canonical.data.length) {
        throw new Error("Le fichier ne contient aucune ligne exploitable.");
      }

      setFileName(file.name);
      setDelimiter(nextDelimiter);
      setColumns(canonical.columns);
      setRows(canonical.data);
      setParseError(null);
      setResult(null);
      toast.success(`${canonical.data.length} ligne(s) detectee(s).`);
    } catch (error: any) {
      setFileName(file.name);
      setColumns([]);
      setRows([]);
      setResult(null);
      setParseError(error?.message || "Impossible de lire le fichier.");
      toast.error(error?.message || "Impossible de lire le fichier.");
    } finally {
      event.target.value = "";
    }
  };

  const handleImport = async () => {
    if (!rows.length) {
      toast.error("Chargez d'abord un fichier CSV.");
      return;
    }

    try {
      setImporting(true);
      const response = await api.post("/students/bulk", {
        students: rows,
        options: { duplicateMode },
      });
      setResult(response.data);
      toast.success("Import termine.");
      onSuccess?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Echec de l'import.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
            Import massif d'eleves
          </DialogTitle>
          <DialogDescription>
            Import CSV ou TSV avec gestion des doublons et rapport detaille.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6">
          <div className="grid gap-4 rounded-xl border border-slate-200 p-4 md:grid-cols-[1fr_auto] md:items-end">
            <div className="space-y-2">
              <Label htmlFor="students-bulk-file">Fichier</Label>
              <Input
                id="students-bulk-file"
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleFileChange}
              />
              <p className="text-xs text-slate-500">
                Colonnes reconnues: firstName, lastName, name, email, phone, gender,
                birthDate, parentName, parentPhone, address, teacher, status.
              </p>
            </div>
            <Button type="button" variant="outline" onClick={handleTemplateDownload}>
              <Download className="mr-2 h-4 w-4" />
              Telecharger le modele
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Mode doublons
              </p>
              <div className="mt-3">
                <Select
                  value={duplicateMode}
                  onValueChange={(value) => setDuplicateMode(value as BulkImportDuplicateMode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="skip">Ignorer les doublons</SelectItem>
                    <SelectItem value="update">Mettre a jour les doublons</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Fichier charge
              </p>
              <p className="mt-3 text-sm font-medium text-slate-900">
                {fileName || "Aucun fichier"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Delimiteur detecte: {delimiter === "\t" ? "tabulation" : delimiter}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Apercu
              </p>
              <p className="mt-3 text-sm font-medium text-slate-900">
                {rows.length} ligne(s) exploitable(s)
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {columns.length} colonne(s) reconnue(s)
              </p>
            </div>
          </div>

          {parseError && (
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>{parseError}</div>
            </div>
          )}

          {columns.length > 0 && (
            <div className="rounded-xl border border-slate-200">
              <div className="border-b border-slate-200 px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">Apercu des lignes</p>
                <p className="text-xs text-slate-500">
                  Colonnes mappees: {columns.join(", ")}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Nom</th>
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Telephone</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, index) => (
                      <tr key={`${row.email || row.phone || row.name || index}`} className="border-t border-slate-100">
                        <td className="px-4 py-3 text-slate-900">
                          {row.name || `${row.firstName || ""} ${row.lastName || ""}`.trim() || "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{row.email || "-"}</td>
                        <td className="px-4 py-3 text-slate-600">{row.phone || "-"}</td>
                        <td className="px-4 py-3 text-slate-600">{row.status || "ACTIVE"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result && (
            <div className="grid gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">Import termine</p>
                    <p className="text-xs text-emerald-700">
                      Mode utilise: {result.duplicateMode === "update" ? "mise a jour" : "ignorance"} des doublons
                    </p>
                  </div>
                </div>
                <Button type="button" variant="outline" onClick={handleReportDownload}>
                  <Download className="mr-2 h-4 w-4" />
                  Rapport detaille
                </Button>
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <div className="rounded-lg bg-white/80 p-3">
                  <p className="text-xs text-slate-500">Total</p>
                  <p className="text-lg font-semibold text-slate-900">
                    {result.summary?.total ?? result.reportRows.length}
                  </p>
                </div>
                <div className="rounded-lg bg-white/80 p-3">
                  <p className="text-xs text-slate-500">Crees</p>
                  <p className="text-lg font-semibold text-emerald-700">{result.importedCount}</p>
                </div>
                <div className="rounded-lg bg-white/80 p-3">
                  <p className="text-xs text-slate-500">Mis a jour</p>
                  <p className="text-lg font-semibold text-blue-700">{result.updatedCount}</p>
                </div>
                <div className="rounded-lg bg-white/80 p-3">
                  <p className="text-xs text-slate-500">Ignores / erreurs</p>
                  <p className="text-lg font-semibold text-amber-700">{result.skippedCount}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Fermer
          </Button>
          <Button
            type="button"
            className="bg-indigo-600 hover:bg-indigo-700"
            onClick={handleImport}
            disabled={importing || rows.length === 0}
          >
            {importing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Import en cours...
              </>
            ) : (
              <>
                <Upload className="mr-2 h-4 w-4" />
                Importer {rows.length > 0 ? `${rows.length} ligne(s)` : ""}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
