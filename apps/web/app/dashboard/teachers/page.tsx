"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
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
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    BookOpen,
    Briefcase,
    Edit,
    Eye,
    GraduationCap,
    Loader2,
    MoreVertical,
    Plus,
    Trash2,
    User,
    Users,
    Wallet,
} from "lucide-react";

// Fallback defaults if config not yet loaded
const FALLBACK_LANGUAGES = ["Allemand", "Anglais", "Espagnol", "Italien", "Arabe", "Chinois", "Francais"];
const FALLBACK_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

interface SchoolLanguageSetting {
    id: string;
    name: string;
    levels: string[];
    active: boolean;
}

interface SchoolConfiguration {
    languages: SchoolLanguageSetting[];
}

interface TeacherStats {
    activeStudents: number;
    totalStudents: number;
    activeEnrollments: number;
    totalEnrollments: number;
    completedEnrollments: number;
    revenueGenerated: number;
}

interface Teacher {
    id: string;
    civility?: string | null;
    firstName: string;
    lastName: string;
    displayName: string;
    email?: string | null;
    phone?: string | null;
    languages: string[];
    levels: string[];
    qualifications?: string | null;
    hireDate?: string | null;
    city?: string | null;
    address?: string | null;
    stats: TeacherStats;
}

interface TeacherForm {
    civility: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    languages: string[];
    levels: string[];
    qualifications: string;
    hireDate: string;
    city: string;
    address: string;
}

const emptyForm: TeacherForm = {
    civility: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    languages: [],
    levels: [],
    qualifications: "",
    hireDate: "",
    city: "",
    address: "",
};

export default function TeachersPage() {
    const { user } = useAuthStore();
    const schoolId = user?.schoolId;
    const canEdit = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [teachers, setTeachers] = useState<Teacher[]>([]);
    const [search, setSearch] = useState("");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
    const [form, setForm] = useState<TeacherForm>(emptyForm);
    const [configuration, setConfiguration] = useState<SchoolConfiguration | null>(null);

    const availableLanguages = configuration?.languages.filter(l => l.active).map(l => l.name) || FALLBACK_LANGUAGES;
    const availableLevels = configuration?.languages
        .filter(l => l.active)
        .flatMap(l => l.levels)
        .filter((v, i, a) => a.indexOf(v) === i) || FALLBACK_LEVELS;

    const filteredTeachers = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) {
            return teachers;
        }

        return teachers.filter((teacher) => {
            return [
                teacher.displayName,
                teacher.email || "",
                teacher.phone || "",
                teacher.languages.join(" "),
                teacher.levels.join(" "),
            ]
                .join(" ")
                .toLowerCase()
                .includes(term);
        });
    }, [search, teachers]);

    const summary = useMemo(() => {
        const uniqueLanguages = new Set(teachers.flatMap((teacher) => teacher.languages));
        return {
            totalTeachers: teachers.length,
            activeStudents: teachers.reduce((sum, teacher) => sum + teacher.stats.activeStudents, 0),
            totalRevenue: teachers.reduce((sum, teacher) => sum + teacher.stats.revenueGenerated, 0),
            languages: uniqueLanguages.size,
        };
    }, [teachers]);

    const fetchTeachers = async () => {
        if (!schoolId) {
            return;
        }

        try {
            setLoading(true);
            const response = await api.get(`/schools/${schoolId}/teachers`);
            setTeachers(response.data);
        } catch (error) {
            console.error(error);
            toast.error("Impossible de charger les enseignants.");
        } finally {
            setLoading(false);
        }
    };

    const fetchConfiguration = async () => {
        try {
            const response = await api.get("/schools/my-school/configuration");
            setConfiguration(response.data);
        } catch (error) {
            console.error("Failed to fetch school configuration", error);
        }
    };

    useEffect(() => {
        fetchTeachers();
        fetchConfiguration();
    }, [schoolId]);

    const openCreateDialog = () => {
        setEditingTeacher(null);
        setForm(emptyForm);
        setDialogOpen(true);
    };

    const openEditDialog = (teacher: Teacher) => {
        setEditingTeacher(teacher);
        setForm({
            civility: teacher.civility || "",
            firstName: teacher.firstName,
            lastName: teacher.lastName,
            email: teacher.email || "",
            phone: teacher.phone || "",
            languages: teacher.languages || [],
            levels: teacher.levels || [],
            qualifications: teacher.qualifications || "",
            hireDate: teacher.hireDate ? teacher.hireDate.split("T")[0] : "",
            city: teacher.city || "",
            address: teacher.address || "",
        });
        setDialogOpen(true);
    };

    const toggleArrayValue = (field: "languages" | "levels", value: string) => {
        setForm((current) => ({
            ...current,
            [field]: current[field].includes(value)
                ? current[field].filter((item) => item !== value)
                : [...current[field], value],
        }));
    };

    const handleSave = async () => {
        if (!schoolId) {
            return;
        }

        if (!form.firstName.trim() || !form.lastName.trim()) {
            toast.error("Le prenom et le nom sont requis.");
            return;
        }

        if (form.languages.length === 0) {
            toast.error("Selectionnez au moins une langue.");
            return;
        }

        if (form.levels.length === 0) {
            toast.error("Selectionnez au moins un niveau.");
            return;
        }

        try {
            setSaving(true);
            const payload = {
                ...form,
                email: form.email || undefined,
                phone: form.phone || undefined,
                qualifications: form.qualifications || undefined,
                hireDate: form.hireDate || undefined,
                city: form.city || undefined,
                address: form.address || undefined,
            };

            if (editingTeacher) {
                await api.patch(`/schools/${schoolId}/teachers/${editingTeacher.id}`, payload);
                toast.success("Enseignant mis a jour.");
            } else {
                await api.post(`/schools/${schoolId}/teachers`, payload);
                toast.success("Enseignant cree.");
            }

            setDialogOpen(false);
            setEditingTeacher(null);
            setForm(emptyForm);
            fetchTeachers();
        } catch (error: any) {
            console.error(error);
            toast.error(error.response?.data?.message || "Erreur lors de l'enregistrement.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (teacher: Teacher) => {
        if (!schoolId) {
            return;
        }

        const confirmed = window.confirm(`Supprimer ${teacher.displayName} ?`);
        if (!confirmed) {
            return;
        }

        try {
            await api.delete(`/schools/${schoolId}/teachers/${teacher.id}`);
            toast.success("Enseignant supprime.");
            fetchTeachers();
        } catch (error: any) {
            console.error(error);
            toast.error(error.response?.data?.message || "Suppression impossible.");
        }
    };

    if (!schoolId) {
        return <div className="p-6 text-sm text-slate-500">Aucune ecole chargee.</div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Enseignants</h1>
                    <p className="text-sm text-slate-500">
                        Annuaire des enseignants, suivi des affectations et charge active.
                    </p>
                </div>
                {canEdit && (
                    <Button onClick={openCreateDialog} className="bg-indigo-600 hover:bg-indigo-700">
                        <Plus className="mr-2 h-4 w-4" /> Nouvel enseignant
                    </Button>
                )}
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <SummaryCard title="Enseignants" value={summary.totalTeachers} icon={User} />
                <SummaryCard title="Eleves actifs" value={summary.activeStudents} icon={Users} />
                <SummaryCard title="Revenus generes" value={`${summary.totalRevenue.toLocaleString()} FCFA`} icon={Wallet} />
                <SummaryCard title="Langues couvertes" value={summary.languages} icon={BookOpen} />
            </div>

            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <CardTitle className="text-base">Liste des enseignants</CardTitle>
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Rechercher par nom, email, langue..."
                        className="max-w-sm"
                    />
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nom</TableHead>
                                <TableHead>Langues</TableHead>
                                <TableHead>Niveaux</TableHead>
                                <TableHead>Eleves actifs</TableHead>
                                <TableHead>Inscriptions</TableHead>
                                <TableHead>Revenus</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                Array.from({ length: 4 }).map((_, index) => (
                                    <TableRow key={index}>
                                        <TableCell colSpan={7} className="py-6 text-center text-sm text-slate-400">
                                            Chargement...
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : filteredTeachers.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-10 text-center text-sm text-slate-500">
                                        Aucun enseignant trouve.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredTeachers.map((teacher) => (
                                    <TableRow key={teacher.id}>
                                        <TableCell>
                                            <div className="space-y-1">
                                                <div className="font-semibold text-slate-900">{teacher.displayName}</div>
                                                <div className="text-xs text-slate-500">{teacher.email || teacher.phone || "Aucun contact"}</div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap gap-1">
                                                {teacher.languages.map((language) => (
                                                    <Badge key={language} variant="outline">{language}</Badge>
                                                ))}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap gap-1">
                                                {teacher.levels.map((level) => (
                                                    <Badge key={level} className="bg-slate-100 text-slate-700 hover:bg-slate-100">{level}</Badge>
                                                ))}
                                            </div>
                                        </TableCell>
                                        <TableCell>{teacher.stats.activeStudents}</TableCell>
                                        <TableCell>
                                            <div className="space-y-1 text-sm">
                                                <div>{teacher.stats.activeEnrollments} actives</div>
                                                <div className="text-xs text-slate-500">{teacher.stats.totalEnrollments} total</div>
                                            </div>
                                        </TableCell>
                                        <TableCell>{teacher.stats.revenueGenerated.toLocaleString()} FCFA</TableCell>
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon">
                                                        <MoreVertical className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem asChild>
                                                        <Link href={`/dashboard/teachers/${teacher.id}`}>
                                                            <Eye className="mr-2 h-4 w-4" /> Voir details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {canEdit && (
                                                        <DropdownMenuItem onClick={() => openEditDialog(teacher)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Modifier
                                                        </DropdownMenuItem>
                                                    )}
                                                    {canEdit && (
                                                        <DropdownMenuItem onClick={() => handleDelete(teacher)} className="text-red-600 focus:text-red-600">
                                                            <Trash2 className="mr-2 h-4 w-4" /> Supprimer
                                                        </DropdownMenuItem>
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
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
                        <DialogTitle>
                            {editingTeacher ? "Modifier l'enseignant" : "Nouvel enseignant"}
                        </DialogTitle>
                        <DialogDescription>
                            Configurez les informations de base, les langues et les niveaux couverts.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label>Civilite</Label>
                            <Input value={form.civility} onChange={(event) => setForm((current) => ({ ...current, civility: event.target.value }))} placeholder="M., Mme..." />
                        </div>
                        <div className="space-y-2">
                            <Label>Date embauche</Label>
                            <Input type="date" value={form.hireDate} onChange={(event) => setForm((current) => ({ ...current, hireDate: event.target.value }))} />
                        </div>
                        <div className="space-y-2">
                            <Label>Prenom</Label>
                            <Input value={form.firstName} onChange={(event) => setForm((current) => ({ ...current, firstName: event.target.value }))} />
                        </div>
                        <div className="space-y-2">
                            <Label>Nom</Label>
                            <Input value={form.lastName} onChange={(event) => setForm((current) => ({ ...current, lastName: event.target.value }))} />
                        </div>
                        <div className="space-y-2">
                            <Label>Email</Label>
                            <Input type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} />
                        </div>
                        <div className="space-y-2">
                            <Label>Telephone</Label>
                            <Input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} />
                        </div>
                        <div className="space-y-2">
                            <Label>Ville</Label>
                            <Input value={form.city} onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))} />
                        </div>
                        <div className="space-y-2">
                            <Label>Adresse</Label>
                            <Input value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} />
                        </div>
                    </div>

                    <div className="space-y-3">
                        <Label>Langues enseignees</Label>
                        <div className="flex flex-wrap gap-2">
                            {availableLanguages.map((language) => (
                                <Button
                                    key={language}
                                    type="button"
                                    variant={form.languages.includes(language) ? "default" : "outline"}
                                    className={form.languages.includes(language) ? "bg-indigo-600 hover:bg-indigo-700" : ""}
                                    onClick={() => toggleArrayValue("languages", language)}
                                >
                                    {language}
                                </Button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-3">
                        <Label>Niveaux couverts</Label>
                        <div className="flex flex-wrap gap-2">
                            {availableLevels.map((level) => (
                                <Button
                                    key={level}
                                    type="button"
                                    variant={form.levels.includes(level) ? "default" : "outline"}
                                    className={form.levels.includes(level) ? "bg-slate-900 hover:bg-slate-800" : ""}
                                    onClick={() => toggleArrayValue("levels", level)}
                                >
                                    {level}
                                </Button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Qualifications</Label>
                        <Textarea
                            rows={4}
                            value={form.qualifications}
                            onChange={(event) => setForm((current) => ({ ...current, qualifications: event.target.value }))}
                            placeholder="Diplomes, certifications, notes internes..."
                        />
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
                        <Button onClick={handleSave} className="bg-indigo-600 hover:bg-indigo-700" disabled={saving}>
                            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                            {editingTeacher ? "Enregistrer" : "Creer"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function SummaryCard({ title, value, icon: Icon }: { title: string; value: string | number; icon: any }) {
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
