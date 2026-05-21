"use client";

import { useEffect, useMemo, useState } from "react";
import api, { getApiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BookOpen,
  Edit,
  GraduationCap,
  Languages,
  Loader2,
  MoreVertical,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

type Course = {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  language: string;
  level: string;
  price: number;
  durationHours?: number | null;
  status: string;
  _count?: {
    enrollments: number;
  };
};

type CourseForm = {
  name: string;
  code: string;
  description: string;
  language: string;
  level: string;
  price: string;
  durationHours: string;
  status: string;
};

const emptyForm: CourseForm = {
  name: "",
  code: "",
  description: "",
  language: "",
  level: "",
  price: "",
  durationHours: "",
  status: "ACTIVE",
};

export default function CoursesPage() {
  const { user } = useAuthStore();
  const canEdit = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [form, setForm] = useState<CourseForm>(emptyForm);

  const uniqueLanguages = useMemo(
    () => Array.from(new Set(courses.map((item) => item.language).filter(Boolean))).sort(),
    [courses],
  );

  const fetchCourses = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (languageFilter !== "all") params.set("language", languageFilter);
      const response = await api.get(`/courses${params.toString() ? `?${params}` : ""}`);
      setCourses(response.data);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Impossible de charger les cours."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, [search, statusFilter, languageFilter]);

  const openCreateDialog = () => {
    setEditingCourse(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEditDialog = (course: Course) => {
    setEditingCourse(course);
    setForm({
      name: course.name,
      code: course.code || "",
      description: course.description || "",
      language: course.language,
      level: course.level,
      price: String(course.price || ""),
      durationHours: course.durationHours ? String(course.durationHours) : "",
      status: course.status,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.language.trim() || !form.level.trim()) {
      toast.error("Nom, langue et niveau sont requis.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      code: form.code.trim() || undefined,
      description: form.description.trim() || undefined,
      language: form.language.trim(),
      level: form.level.trim(),
      price: form.price ? Number(form.price) : 0,
      durationHours: form.durationHours ? Number(form.durationHours) : undefined,
      status: form.status,
    };

    try {
      setSaving(true);
      if (editingCourse) {
        await api.patch(`/courses/${editingCourse.id}`, payload);
        toast.success("Cours mis a jour.");
      } else {
        await api.post("/courses", payload);
        toast.success("Cours cree avec succes.");
      }
      setDialogOpen(false);
      setForm(emptyForm);
      fetchCourses();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Impossible d'enregistrer ce cours."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (course: Course) => {
    if (course._count?.enrollments) {
      toast.error("Ce cours est deja utilise par des inscriptions.");
      return;
    }

    if (!window.confirm(`Supprimer le cours "${course.name}" ?`)) {
      return;
    }

    try {
      await api.delete(`/courses/${course.id}`);
      toast.success("Cours supprime.");
      fetchCourses();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Suppression impossible."));
    }
  };

  const totalEnrollments = courses.reduce((sum, item) => sum + (item._count?.enrollments || 0), 0);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cours & Programmes</h1>
          <p className="text-sm text-slate-500">
            Structurez vos formations par langue, niveau et tarif.
          </p>
        </div>
        {canEdit ? (
          <Button onClick={openCreateDialog} className="bg-indigo-600 hover:bg-indigo-700">
            <Plus className="mr-2 h-4 w-4" /> Nouveau cours
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard title="Cours actifs" value={courses.filter((item) => item.status === "ACTIVE").length} icon={BookOpen} />
        <KpiCard title="Langues couvertes" value={uniqueLanguages.length} icon={Languages} />
        <KpiCard title="Inscriptions liees" value={totalEnrollments} icon={GraduationCap} />
      </div>

      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>Catalogue</CardTitle>
          <CardDescription>Recherchez et filtrez vos cours rapidement.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nom, code, description..."
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="ACTIVE">Actif</SelectItem>
                <SelectItem value="INACTIVE">Inactif</SelectItem>
                <SelectItem value="ARCHIVED">Archive</SelectItem>
              </SelectContent>
            </Select>
            <Select value={languageFilter} onValueChange={setLanguageFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Langue" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les langues</SelectItem>
                {uniqueLanguages.map((language) => (
                  <SelectItem key={language} value={language}>
                    {language}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Chargement des cours...
            </div>
          ) : courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
              <p className="font-semibold text-slate-900">Aucun cours configure.</p>
              <p className="mt-2 text-sm text-slate-500">
                Creez votre premier cours pour structurer les inscriptions.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {courses.map((course) => (
                <Card key={course.id} className="border-slate-200 shadow-sm">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-semibold text-slate-900">{course.name}</h3>
                          <Badge variant="outline">{course.code || "Sans code"}</Badge>
                          <Badge className={course.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}>
                            {course.status}
                          </Badge>
                        </div>
                        <p className="text-sm text-slate-500">
                          {course.description || "Aucune description fournie."}
                        </p>
                      </div>
                      {canEdit ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEditDialog(course)}>
                              <Edit className="mr-2 h-4 w-4" /> Modifier
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDelete(course)}
                              className="text-red-600 focus:text-red-600"
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Supprimer
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <InfoLine label="Langue" value={course.language} />
                      <InfoLine label="Niveau" value={course.level} />
                      <InfoLine label="Prix" value={`${Number(course.price || 0).toLocaleString("fr-FR")} FCFA`} />
                      <InfoLine
                        label="Duree"
                        value={course.durationHours ? `${course.durationHours} h` : "Non definie"}
                      />
                      <InfoLine
                        label="Inscriptions"
                        value={String(course._count?.enrollments || 0)}
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingCourse ? "Modifier le cours" : "Nouveau cours"}</DialogTitle>
            <DialogDescription>
              Definissez la langue, le niveau et le tarif de la formation.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2 md:grid-cols-2">
            <Field label="Nom">
              <Input value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} />
            </Field>
            <Field label="Code">
              <Input value={form.code} onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))} />
            </Field>
            <Field label="Langue">
              <Input value={form.language} onChange={(event) => setForm((prev) => ({ ...prev, language: event.target.value }))} />
            </Field>
            <Field label="Niveau">
              <Input value={form.level} onChange={(event) => setForm((prev) => ({ ...prev, level: event.target.value }))} />
            </Field>
            <Field label="Prix (FCFA)">
              <Input type="number" value={form.price} onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))} />
            </Field>
            <Field label="Duree (heures)">
              <Input type="number" value={form.durationHours} onChange={(event) => setForm((prev) => ({ ...prev, durationHours: event.target.value }))} />
            </Field>
            <div className="md:col-span-2">
              <Field label="Description">
                <Input value={form.description} onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))} />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Statut">
                <Select value={form.status} onValueChange={(value) => setForm((prev) => ({ ...prev, status: value }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Statut" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Actif</SelectItem>
                    <SelectItem value="INACTIVE">Inactif</SelectItem>
                    <SelectItem value="ARCHIVED">Archive</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Annuler
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingCourse ? "Enregistrer" : "Creer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KpiCard({ title, value, icon: Icon }: { title: string; value: number; icon: any }) {
  return (
    <Card className="border-slate-200">
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
        </div>
        <div className="rounded-2xl bg-indigo-50 p-3 text-indigo-600">
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-sm font-medium text-slate-900">{value}</p>
    </div>
  );
}
