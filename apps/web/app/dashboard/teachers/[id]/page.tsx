"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { ArrowLeft, Loader2, Plus, User, Users, Wallet, XCircle } from "lucide-react";

interface TeacherStats {
    activeStudents: number;
    totalStudents: number;
    activeEnrollments: number;
    totalEnrollments: number;
    completedEnrollments: number;
    revenueGenerated: number;
}

interface Enrollment {
    id: string;
    language: string;
    level: string;
    status: string;
    balance: number;
    session?: { name: string };
}

interface AssignedStudent {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    teacher?: string | null;
    enrollments: Enrollment[];
}

interface TeacherDetail {
    id: string;
    displayName: string;
    email?: string | null;
    phone?: string | null;
    languages: string[];
    levels: string[];
    qualifications?: string | null;
    city?: string | null;
    address?: string | null;
    hireDate?: string | null;
    stats: TeacherStats;
    students: AssignedStudent[];
}

interface SearchStudent {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    teacher?: string | null;
}

export default function TeacherDetailPage() {
    const params = useParams();
    const teacherId = params.id as string;
    const { user } = useAuthStore();
    const schoolId = user?.schoolId;
    const canEdit = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

    const [loading, setLoading] = useState(true);
    const [assigning, setAssigning] = useState<string | null>(null);
    const [teacher, setTeacher] = useState<TeacherDetail | null>(null);
    const [studentSearch, setStudentSearch] = useState("");
    const [studentResults, setStudentResults] = useState<SearchStudent[]>([]);
    const [searchingStudents, setSearchingStudents] = useState(false);

    const assignedStudentIds = useMemo(
        () => new Set((teacher?.students || []).map((student) => student.id)),
        [teacher],
    );

    const fetchTeacher = async () => {
        if (!schoolId || !teacherId) {
            return;
        }

        try {
            setLoading(true);
            const response = await api.get(`/schools/${schoolId}/teachers/${teacherId}`);
            setTeacher(response.data);
        } catch (error) {
            console.error(error);
            toast.error("Impossible de charger cette fiche enseignant.");
        } finally {
            setLoading(false);
        }
    };

    const searchStudents = async (term: string) => {
        if (!term.trim()) {
            setStudentResults([]);
            return;
        }

        try {
            setSearchingStudents(true);
            const response = await api.get(`/students?search=${encodeURIComponent(term)}`);
            const rows = (response.data || []) as SearchStudent[];
            setStudentResults(rows.filter((student) => !assignedStudentIds.has(student.id)));
        } catch (error) {
            console.error(error);
            toast.error("Recherche eleves impossible.");
        } finally {
            setSearchingStudents(false);
        }
    };

    useEffect(() => {
        fetchTeacher();
    }, [schoolId, teacherId]);

    useEffect(() => {
        if (!studentSearch.trim()) {
            setStudentResults([]);
            return;
        }

        const timer = setTimeout(() => {
            searchStudents(studentSearch);
        }, 300);

        return () => clearTimeout(timer);
    }, [studentSearch, assignedStudentIds]);

    const assignStudent = async (studentId: string) => {
        if (!schoolId) {
            return;
        }

        try {
            setAssigning(studentId);
            await api.post(`/schools/${schoolId}/teachers/${teacherId}/assign-students`, {
                studentIds: [studentId],
            });
            toast.success("Eleve assigne.");
            setStudentSearch("");
            setStudentResults([]);
            fetchTeacher();
        } catch (error: any) {
            console.error(error);
            toast.error(error.response?.data?.message || "Assignation impossible.");
        } finally {
            setAssigning(null);
        }
    };

    const unassignStudent = async (studentId: string) => {
        if (!schoolId) {
            return;
        }

        try {
            setAssigning(studentId);
            await api.post(`/schools/${schoolId}/teachers/${teacherId}/unassign-students`, {
                studentIds: [studentId],
            });
            toast.success("Eleve retire de cet enseignant.");
            fetchTeacher();
        } catch (error: any) {
            console.error(error);
            toast.error(error.response?.data?.message || "Retrait impossible.");
        } finally {
            setAssigning(null);
        }
    };

    if (!schoolId) {
        return <div className="p-6 text-sm text-slate-500">Aucune ecole chargee.</div>;
    }

    if (loading) {
        return <div className="p-6 text-sm text-slate-500">Chargement...</div>;
    }

    if (!teacher) {
        return <div className="p-6 text-sm text-slate-500">Enseignant introuvable.</div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-2">
                    <Link href="/dashboard/teachers" className="inline-flex items-center text-sm text-slate-500 hover:text-slate-900">
                        <ArrowLeft className="mr-2 h-4 w-4" /> Retour aux enseignants
                    </Link>
                    <h1 className="text-3xl font-bold text-slate-900">{teacher.displayName}</h1>
                    <p className="text-sm text-slate-500">{teacher.email || teacher.phone || "Aucun contact renseigne"}</p>
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <MetricCard title="Eleves actifs" value={teacher.stats.activeStudents} icon={Users} />
                <MetricCard title="Eleves total" value={teacher.stats.totalStudents} icon={User} />
                <MetricCard title="Inscriptions" value={teacher.stats.totalEnrollments} icon={Plus} />
                <MetricCard title="Revenus" value={`${teacher.stats.revenueGenerated.toLocaleString()} FCFA`} icon={Wallet} />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="border-slate-200 shadow-sm lg:col-span-1">
                    <CardHeader>
                        <CardTitle className="text-base">Informations</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm text-slate-600">
                        <InfoLine label="Langues" value={teacher.languages.join(", ") || "Aucune"} />
                        <InfoLine label="Niveaux" value={teacher.levels.join(", ") || "Aucun"} />
                        <InfoLine label="Ville" value={teacher.city || "Non renseignee"} />
                        <InfoLine label="Adresse" value={teacher.address || "Non renseignee"} />
                        <InfoLine label="Date embauche" value={teacher.hireDate ? new Date(teacher.hireDate).toLocaleDateString("fr-FR") : "Non renseignee"} />
                        <InfoLine label="Qualifications" value={teacher.qualifications || "Aucune note"} />
                    </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-sm lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-base">Affecter des eleves</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {canEdit ? (
                            <>
                                <Input
                                    placeholder="Rechercher un eleve a affecter..."
                                    value={studentSearch}
                                    onChange={(event) => setStudentSearch(event.target.value)}
                                />
                                <div className="space-y-2">
                                    {searchingStudents ? (
                                        <div className="text-sm text-slate-500">Recherche en cours...</div>
                                    ) : studentResults.length === 0 ? (
                                        <div className="text-sm text-slate-500">Aucun eleve a proposer pour cette recherche.</div>
                                    ) : (
                                        studentResults.slice(0, 6).map((student) => (
                                            <div key={student.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                                                <div>
                                                    <div className="font-medium text-slate-900">{student.name}</div>
                                                    <div className="text-xs text-slate-500">{student.email || student.phone || "Aucun contact"}</div>
                                                </div>
                                                <Button onClick={() => assignStudent(student.id)} disabled={assigning === student.id}>
                                                    {assigning === student.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                                                    Assigner
                                                </Button>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="text-sm text-slate-500">Lecture seule.</div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Card className="border-slate-200 shadow-sm">
                <CardHeader>
                    <CardTitle className="text-base">Eleves assignes</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Eleve</TableHead>
                                <TableHead>Inscriptions</TableHead>
                                <TableHead>Situation</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {teacher.students.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="py-10 text-center text-sm text-slate-500">
                                        Aucun eleve n'est assigne a cet enseignant.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                teacher.students.map((student) => {
                                    const activeEnrollments = student.enrollments.filter((enrollment) => enrollment.status === "EN_COURS");
                                    const openBalance = student.enrollments.reduce((sum, enrollment) => sum + enrollment.balance, 0);

                                    return (
                                        <TableRow key={student.id}>
                                            <TableCell>
                                                <div className="space-y-1">
                                                    <div className="font-medium text-slate-900">{student.name}</div>
                                                    <div className="text-xs text-slate-500">{student.email || student.phone || "Aucun contact"}</div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {student.enrollments.slice(0, 3).map((enrollment) => (
                                                        <Badge key={enrollment.id} variant="outline">
                                                            {enrollment.language} {enrollment.level}
                                                        </Badge>
                                                    ))}
                                                    {student.enrollments.length > 3 && (
                                                        <Badge className="bg-slate-100 text-slate-700 hover:bg-slate-100">+{student.enrollments.length - 3}</Badge>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="space-y-1 text-sm">
                                                    <div>{activeEnrollments.length} en cours</div>
                                                    <div className="text-xs text-slate-500">Solde: {openBalance.toLocaleString()} FCFA</div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {canEdit && (
                                                    <Button
                                                        variant="outline"
                                                        onClick={() => unassignStudent(student.id)}
                                                        disabled={assigning === student.id}
                                                    >
                                                        {assigning === student.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <XCircle className="mr-2 h-4 w-4" />}
                                                        Retirer
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}

function MetricCard({ title, value, icon: Icon }: { title: string; value: string | number; icon: any }) {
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

function InfoLine({ label, value }: { label: string; value: string }) {
    return (
        <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
            <div className="text-sm text-slate-700">{value}</div>
        </div>
    );
}
