"use client";

import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { downloadPdf, openPdfInNewTab } from "@/lib/pdf-utils";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { CheckCircle2, Download, Eye, FileText, Loader2, Plus, Printer, ShieldCheck } from "lucide-react";

interface DocumentSummary {
    total: number;
    certificates: number;
    attestations: number;
    sent: number;
    thisMonth: number;
}

interface EligibleEnrollment {
    id: string;
    language: string;
    level: string;
    status: string;
    price: number;
    totalPaid: number;
    balance: number;
    startDate?: string | null;
    endDate?: string | null;
    sessionName?: string | null;
    student: {
        id: string;
        name: string;
        teacher?: string | null;
    };
    eligibility: {
        certificate: boolean;
        attestation: boolean;
    };
}

interface GeneratedDocument {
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
    status: "GENERATED" | "SENT";
    downloadCount: number;
    printCount: number;
    sentCount: number;
    lastSentAt?: string | null;
}

interface LibraryResponse {
    summary: DocumentSummary;
    documents: GeneratedDocument[];
    eligibleEnrollments: EligibleEnrollment[];
}

export default function DocumentsPage() {
    const { user } = useAuthStore();
    const schoolId = user?.schoolId;
    const canGenerate = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [batchDialogOpen, setBatchDialogOpen] = useState(false);
    const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<string[]>([]);
    const [library, setLibrary] = useState<LibraryResponse | null>(null);
    const [form, setForm] = useState({
        type: "ATTESTATION" as "CERTIFICATE" | "ATTESTATION",
        enrollmentId: "",
        issueDate: new Date().toISOString().split("T")[0],
        comment: "",
    });

    const fetchLibrary = async () => {
        if (!schoolId) {
            return;
        }

        try {
            setLoading(true);
            const response = await api.get(`/schools/${schoolId}/generated-documents`);
            setLibrary(response.data);
        } catch (error) {
            console.error(error);
            toast.error("Impossible de charger la bibliotheque de documents.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLibrary();
    }, [schoolId]);

    const filteredEligibleEnrollments = useMemo(() => {
        const rows = library?.eligibleEnrollments || [];
        return rows.filter((row) => row.eligibility[form.type === "CERTIFICATE" ? "certificate" : "attestation"]);
    }, [library, form.type]);

    const selectedEnrollment = filteredEligibleEnrollments.find((row) => row.id === form.enrollmentId) || null;

    const selectedBatchEnrollments = filteredEligibleEnrollments.filter((row) =>
        selectedEnrollmentIds.includes(row.id),
    );

    const handleGenerate = async () => {
        if (!schoolId) {
            return;
        }

        if (!form.enrollmentId) {
            toast.error("Selectionnez une inscription.");
            return;
        }

        try {
            setSaving(true);
            await api.post(`/schools/${schoolId}/generated-documents`, {
                type: form.type,
                enrollmentId: form.enrollmentId,
                issueDate: form.issueDate,
                comment: form.comment || undefined,
            });
            toast.success("Document genere.");
            setDialogOpen(false);
            setForm({
                type: "ATTESTATION",
                enrollmentId: "",
                issueDate: new Date().toISOString().split("T")[0],
                comment: "",
            });
            fetchLibrary();
        } catch (error: any) {
            console.error(error);
            toast.error(error.response?.data?.message || "Generation impossible.");
        } finally {
            setSaving(false);
        }
    };

    const handleDownload = async (document: GeneratedDocument) => {
        if (!schoolId) {
            return;
        }

        try {
            await downloadPdf(
                `/schools/${schoolId}/generated-documents/${document.id}/download`,
                `${document.number}.pdf`,
            );
        } catch {
            toast.error("Telechargement impossible.");
        }
    };

    const handlePrint = async (document: GeneratedDocument) => {
        if (!schoolId) {
            return;
        }

        try {
            await api.post(`/schools/${schoolId}/generated-documents/${document.id}/mark-printed`);
            await openPdfInNewTab(`/schools/${schoolId}/generated-documents/${document.id}/download`);
            fetchLibrary();
        } catch {
            toast.error("Ouverture du document impossible.");
        }
    };

    const toggleBatchSelection = (enrollmentId: string) => {
        setSelectedEnrollmentIds((current) =>
            current.includes(enrollmentId)
                ? current.filter((id) => id !== enrollmentId)
                : [...current, enrollmentId],
        );
    };

    const handleGenerateBatch = async () => {
        if (!schoolId) {
            return;
        }

        if (selectedEnrollmentIds.length === 0) {
            toast.error("Selectionnez au moins une inscription.");
            return;
        }

        try {
            setSaving(true);
            const response = await api.post(`/schools/${schoolId}/generated-documents/batch`, {
                type: form.type,
                enrollmentIds: selectedEnrollmentIds,
                issueDate: form.issueDate,
                comment: form.comment || undefined,
            });
            toast.success(
                `${response.data.summary.generated} document(s) genere(s), ${response.data.summary.failed} echec(s).`,
            );
            setBatchDialogOpen(false);
            setSelectedEnrollmentIds([]);
            fetchLibrary();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Generation batch impossible.");
        } finally {
            setSaving(false);
        }
    };

    if (!schoolId) {
        return <div className="p-6 text-sm text-slate-500">Aucune ecole chargee.</div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Documents</h1>
                    <p className="text-sm text-slate-500">
                        Generation, telechargement et verification des attestations et certificats.
                    </p>
                </div>
                {canGenerate && (
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setBatchDialogOpen(true)}>
                            <CheckCircle2 className="mr-2 h-4 w-4" /> Generation batch
                        </Button>
                        <Button onClick={() => setDialogOpen(true)} className="bg-indigo-600 hover:bg-indigo-700">
                            <Plus className="mr-2 h-4 w-4" /> Generer un document
                        </Button>
                    </div>
                )}
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                <StatCard title="Documents" value={library?.summary.total || 0} icon={FileText} />
                <StatCard title="Certificats" value={library?.summary.certificates || 0} icon={ShieldCheck} />
                <StatCard title="Attestations" value={library?.summary.attestations || 0} icon={CheckCircle2} />
                <StatCard title="Envoyes" value={library?.summary.sent || 0} icon={Eye} />
                <StatCard title="Ce mois" value={library?.summary.thisMonth || 0} icon={Plus} />
            </div>

            <Card className="border-slate-200 shadow-sm">
                <CardHeader>
                    <CardTitle className="text-base">Documents generes</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Numero</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Eleve</TableHead>
                                <TableHead>Formation</TableHead>
                                <TableHead>Date emission</TableHead>
                                <TableHead>Statut</TableHead>
                                <TableHead>Stats</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="py-10 text-center text-sm text-slate-500">
                                        Chargement...
                                    </TableCell>
                                </TableRow>
                            ) : (library?.documents || []).length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="py-10 text-center text-sm text-slate-500">
                                        Aucun document genere pour le moment.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                library?.documents.map((document) => (
                                    <TableRow key={document.id}>
                                        <TableCell className="font-medium text-slate-900">
                                            <Link href={`/dashboard/documents/${document.id}`} className="hover:text-indigo-600 hover:underline">
                                                {document.number}
                                            </Link>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline">
                                                {document.type === "CERTIFICATE" ? "Certificat" : "Attestation"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="space-y-1">
                                                <div className="font-medium text-slate-900">{document.studentName}</div>
                                                <div className="text-xs text-slate-500">{document.generatedByEmail || "Systeme"}</div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="space-y-1 text-sm">
                                                <div>{document.language} {document.level}</div>
                                                <div className="text-xs text-slate-500">{document.sessionName || "Session standard"}</div>
                                            </div>
                                        </TableCell>
                                        <TableCell>{new Date(document.issueDate).toLocaleDateString("fr-FR")}</TableCell>
                                        <TableCell>
                                            <Badge variant={document.status === "SENT" ? "default" : "secondary"}>
                                                {document.status === "SENT" ? "Envoye" : "Genere"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="space-y-1 text-sm">
                                                <div>{document.downloadCount} telechargements</div>
                                                <div className="text-xs text-slate-500">{document.printCount} impressions</div>
                                                <div className="text-xs text-slate-500">
                                                    {document.sentCount} envoi(s)
                                                    {document.lastSentAt ? ` · ${new Date(document.lastSentAt).toLocaleDateString("fr-FR")}` : ""}
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="outline" size="icon" onClick={() => handleDownload(document)}>
                                                    <Download className="h-4 w-4" />
                                                </Button>
                                                <Button variant="outline" size="icon" onClick={() => handlePrint(document)}>
                                                    <Printer className="h-4 w-4" />
                                                </Button>
                                                <Button asChild variant="outline" size="icon">
                                                    <a href={`/verify/${encodeURIComponent(document.number)}`} target="_blank" rel="noreferrer">
                                                        <Eye className="h-4 w-4" />
                                                    </a>
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Generer un document</DialogTitle>
                        <DialogDescription>
                            Selectionnez une inscription eligibile puis le type de document a produire.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label>Type de document</Label>
                            <Select value={form.type} onValueChange={(value: "CERTIFICATE" | "ATTESTATION") => setForm((current) => ({ ...current, type: value, enrollmentId: "" }))}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Choisir un type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ATTESTATION">Attestation de scolarite</SelectItem>
                                    <SelectItem value="CERTIFICATE">Certificat de fin de niveau</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Date emission</Label>
                            <Input type="date" value={form.issueDate} onChange={(event) => setForm((current) => ({ ...current, issueDate: event.target.value }))} />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Inscription</Label>
                        <Select value={form.enrollmentId} onValueChange={(value) => setForm((current) => ({ ...current, enrollmentId: value }))}>
                            <SelectTrigger>
                                <SelectValue placeholder="Choisir une inscription" />
                            </SelectTrigger>
                            <SelectContent>
                                {filteredEligibleEnrollments.map((enrollment) => (
                                    <SelectItem key={enrollment.id} value={enrollment.id}>
                                        {enrollment.student.name} - {enrollment.language} {enrollment.level} - {enrollment.sessionName || "Session standard"}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {selectedEnrollment && (
                        <Card className="border-slate-200 bg-slate-50/60">
                            <CardContent className="p-4 text-sm text-slate-700">
                                <div className="font-medium text-slate-900">{selectedEnrollment.student.name}</div>
                                <div className="mt-1">{selectedEnrollment.language} {selectedEnrollment.level} - {selectedEnrollment.sessionName || "Session standard"}</div>
                                <div className="mt-1 text-xs text-slate-500">
                                    Statut: {selectedEnrollment.status} | Solde: {selectedEnrollment.balance.toLocaleString()} FCFA
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    <div className="space-y-2">
                        <Label>Commentaire</Label>
                        <Textarea
                            rows={4}
                            value={form.comment}
                            onChange={(event) => setForm((current) => ({ ...current, comment: event.target.value }))}
                            placeholder="Mention, note interne ou commentaire libre"
                        />
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
                        <Button onClick={handleGenerate} className="bg-indigo-600 hover:bg-indigo-700" disabled={saving}>
                            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                            Generer
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={batchDialogOpen} onOpenChange={setBatchDialogOpen}>
                <DialogContent className="sm:max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>Generation batch</DialogTitle>
                        <DialogDescription>
                            Selectionnez plusieurs inscriptions eligibles pour generer des documents en serie.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label>Type de document</Label>
                            <Select value={form.type} onValueChange={(value: "CERTIFICATE" | "ATTESTATION") => {
                                setForm((current) => ({ ...current, type: value }));
                                setSelectedEnrollmentIds([]);
                            }}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Choisir un type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ATTESTATION">Attestation</SelectItem>
                                    <SelectItem value="CERTIFICATE">Certificat</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Date emission</Label>
                            <Input type="date" value={form.issueDate} onChange={(event) => setForm((current) => ({ ...current, issueDate: event.target.value }))} />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Commentaire commun</Label>
                        <Textarea
                            rows={3}
                            value={form.comment}
                            onChange={(event) => setForm((current) => ({ ...current, comment: event.target.value }))}
                            placeholder="Commentaire ajoute sur tous les documents du lot"
                        />
                    </div>

                    <div className="rounded-xl border border-slate-200">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                            <p className="text-sm font-semibold text-slate-900">Inscriptions eligibles</p>
                            <p className="text-xs text-slate-500">{selectedEnrollmentIds.length} selectionnee(s)</p>
                        </div>
                        <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100">
                            {filteredEligibleEnrollments.length === 0 ? (
                                <div className="px-4 py-8 text-center text-sm text-slate-500">
                                    Aucune inscription eligible pour ce type de document.
                                </div>
                            ) : (
                                filteredEligibleEnrollments.map((enrollment) => (
                                    <label
                                        key={enrollment.id}
                                        className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-slate-50"
                                    >
                                        <input
                                            type="checkbox"
                                            className="mt-1 h-4 w-4 rounded border-slate-300"
                                            checked={selectedEnrollmentIds.includes(enrollment.id)}
                                            onChange={() => toggleBatchSelection(enrollment.id)}
                                        />
                                        <div className="space-y-1">
                                            <div className="font-medium text-slate-900">
                                                {enrollment.student.name} - {enrollment.language} {enrollment.level}
                                            </div>
                                            <div className="text-xs text-slate-500">
                                                {enrollment.sessionName || "Session standard"} | Statut: {enrollment.status} | Solde: {enrollment.balance.toLocaleString()} FCFA
                                            </div>
                                        </div>
                                    </label>
                                ))
                            )}
                        </div>
                    </div>

                    {selectedBatchEnrollments.length > 0 && (
                        <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
                            Lot pret: {selectedBatchEnrollments.map((item) => item.student.name).join(", ")}
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setBatchDialogOpen(false)}>Annuler</Button>
                        <Button onClick={handleGenerateBatch} className="bg-indigo-600 hover:bg-indigo-700" disabled={saving}>
                            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                            Generer le lot
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function StatCard({ title, value, icon: Icon }: { title: string; value: string | number; icon: any }) {
    return (
        <Card className="border-slate-200 shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</p>
                    <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
                </div>
                <div className="rounded-xl bg-slate-100 p-3 text-slate-700">
                    <Icon className="h-5 w-5" />
                </div>
            </CardContent>
        </Card>
    );
}
