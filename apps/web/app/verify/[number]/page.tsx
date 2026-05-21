"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";

interface VerificationPayload {
    valid: boolean;
    type: string;
    number: string;
    issueDate: string;
    school: {
        id: string;
        name: string;
    };
    beneficiary: {
        id: string;
        name: string;
    };
    training: {
        language: string;
        level: string;
        sessionName?: string | null;
        teacherName?: string | null;
    };
    metadata: {
        version: number;
        generatedAt: string;
        verificationCount: number;
    };
}

export default function VerifyDocumentPage() {
    const params = useParams();
    const number = decodeURIComponent(params.number as string);
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<VerificationPayload | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const run = async () => {
            try {
                setLoading(true);
                setError(null);
                const rawApiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3100";
                const apiBaseUrl = rawApiBaseUrl.endsWith("/api")
                    ? rawApiBaseUrl
                    : `${rawApiBaseUrl.replace(/\/+$/, "")}/api`;
                const response = await fetch(`${apiBaseUrl}/verify/${encodeURIComponent(number)}`);

                if (!response.ok) {
                    throw new Error("Document introuvable");
                }

                const payload = await response.json();
                const normalized = payload?.success === true && "data" in payload ? payload.data : payload;
                setData(normalized);
            } catch (err: any) {
                setData(null);
                setError(err.message || "Verification impossible");
            } finally {
                setLoading(false);
            }
        };

        run();
    }, [number]);

    return (
        <div className="min-h-screen bg-slate-100 px-4 py-10">
            <div className="mx-auto max-w-3xl space-y-6">
                <div className="text-center">
                    <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm">
                        <ShieldCheck className="h-4 w-4" /> Verification publique de document
                    </div>
                </div>

                <Card className="border-slate-200 shadow-sm">
                    <CardHeader className="text-center">
                        <CardTitle className="text-2xl font-bold text-slate-900">Controle d'authenticite</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {loading ? (
                            <div className="py-10 text-center text-sm text-slate-500">Verification en cours...</div>
                        ) : error || !data ? (
                            <div className="space-y-4 text-center">
                                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-600">
                                    <ShieldAlert className="h-8 w-8" />
                                </div>
                                <div>
                                    <h2 className="text-xl font-semibold text-slate-900">Document non trouve</h2>
                                    <p className="mt-2 text-sm text-slate-500">
                                        Numero recherche: <span className="font-medium text-slate-700">{number}</span>
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">{error || "Le document ne correspond a aucun enregistrement valide."}</p>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <div className="flex flex-col items-center gap-3 text-center">
                                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                                        <CheckCircle2 className="h-8 w-8" />
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-semibold text-slate-900">Document authentique</h2>
                                        <p className="mt-2 text-sm text-slate-500">
                                            Ce document a ete emis par l'etablissement enregistre dans LinguaManager.
                                        </p>
                                    </div>
                                    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                                        {data.type === "CERTIFICATE" ? "Certificat" : "Attestation"}
                                    </Badge>
                                </div>

                                <div className="grid gap-4 md:grid-cols-2">
                                    <InfoCard label="Numero" value={data.number} />
                                    <InfoCard label="Date emission" value={new Date(data.issueDate).toLocaleDateString("fr-FR")} />
                                    <InfoCard label="Etablissement" value={data.school.name} />
                                    <InfoCard label="Beneficiaire" value={data.beneficiary.name} />
                                    <InfoCard label="Formation" value={`${data.training.language} ${data.training.level}`} />
                                    <InfoCard label="Session" value={data.training.sessionName || "Session standard"} />
                                </div>

                                <Card className="border-slate-200 bg-slate-50/70">
                                    <CardContent className="space-y-2 p-4 text-sm text-slate-700">
                                        <div><span className="font-semibold">Enseignant:</span> {data.training.teacherName || "Non assigne"}</div>
                                        <div><span className="font-semibold">Version:</span> {data.metadata.version}</div>
                                        <div><span className="font-semibold">Genere le:</span> {new Date(data.metadata.generatedAt).toLocaleString("fr-FR")}</div>
                                        <div><span className="font-semibold">Nombre de verifications:</span> {data.metadata.verificationCount}</div>
                                    </CardContent>
                                </Card>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
                    <Button variant="outline" onClick={() => window.print()}>
                        Imprimer cette verification
                    </Button>
                    <Button asChild>
                        <Link href="/login">Acceder a LinguaManager</Link>
                    </Button>
                </div>
            </div>
        </div>
    );
}

function InfoCard({ label, value }: { label: string; value: string }) {
    return (
        <Card className="border-slate-200 shadow-none">
            <CardContent className="space-y-2 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
                <div className="text-sm font-medium text-slate-900">{value}</div>
            </CardContent>
        </Card>
    );
}
