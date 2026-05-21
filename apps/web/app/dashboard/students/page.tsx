"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  CreditCard,
  Download,
  Filter,
  Lock,
  Mail,
  MoreVertical,
  Phone,
  Plus,
  Search,
  Settings,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { useFeatures } from "@/hooks/use-features";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FeatureLockedMessage } from "@/components/feature-locked-message";
import { StudentDialog } from "@/components/dashboard/student-dialog";
import { BulkImportDialog } from "@/components/dashboard/bulk-import-dialog";
import { toast } from "sonner";

type Suggestion = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
  sessionName: string | null;
  level: string | null;
  language: string | null;
};

type StudentEnrollment = {
  id: string;
  language: string;
  level: string;
  balance: number;
  session?: {
    name?: string;
  } | null;
};

type Student = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
  level?: string | null;
  language?: string | null;
  enrollments?: StudentEnrollment[];
  _count?: {
    payments: number;
  };
};

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LANGUAGES = ["Anglais", "Francais", "Espagnol", "Allemand"];

export default function StudentsPage() {
  const { user } = useAuthStore();
  const { hasFeature, loading: featuresLoading } = useFeatures();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [students, setStudents] = useState<Student[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [studentDialogOpen, setStudentDialogOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [filters, setFilters] = useState({
    status: "",
    level: "",
    language: "",
    sessionId: "",
    balance: "",
    age: "",
    enrolledSince: "",
  });
  const [sort, setSort] = useState({
    sortBy: "name",
    sortOrder: "asc" as "asc" | "desc",
  });
  const [sessions, setSessions] = useState<any[]>([]);

  const canListStudents = hasFeature("students_crud");
  const canExport = hasFeature("exports_csv");
  const hasAdvancedFilters = hasFeature("advanced_filters");
  const isEditor =
    (user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY") &&
    canListStudents;

  useEffect(() => {
    if (!isEditor || searchParams.get("action") !== "create") {
      return;
    }

    setStudentDialogOpen(true);
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("action");
    router.replace(nextParams.size ? `${pathname}?${nextParams.toString()}` : pathname);
  }, [isEditor, pathname, router, searchParams]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.append("search", search.trim());
    if (filters.status) params.append("status", filters.status);
    if (filters.level) params.append("level", filters.level);
    if (filters.language) params.append("language", filters.language);
    if (filters.sessionId) params.append("sessionId", filters.sessionId);
    if (filters.balance) params.append("balance", filters.balance);
    if (filters.age) params.append("age", filters.age);
    if (filters.enrolledSince) params.append("enrolledSince", filters.enrolledSince);
    params.append("sortBy", sort.sortBy);
    params.append("sortOrder", sort.sortOrder);
    return params.toString();
  }, [filters, search, sort]);

  const fetchStudents = async () => {
    try {
      setLoading(true);
      const response = await api.get(`/students?${queryString}`);
      setStudents(response.data);
    } catch (error) {
      console.warn("Erreur lors de la recuperation des etudiants:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSessions = async () => {
    try {
      const response = await api.get("/sessions");
      setSessions(response.data || []);
    } catch (error) {
      console.warn(error);
    }
  };

  const fetchSuggestions = async () => {
    const query = search.trim();
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }

    try {
      const response = await api.get(`/students/suggestions?search=${encodeURIComponent(query)}`);
      setSuggestions(response.data || []);
    } catch (error) {
      console.warn("Erreur suggestions etudiants:", error);
    }
  };

  useEffect(() => {
    if (canListStudents) {
      fetchSessions();
    }
  }, [canListStudents]);

  useEffect(() => {
    if (!canListStudents) return;
    const timer = setTimeout(() => {
      fetchStudents();
    }, 250);
    return () => clearTimeout(timer);
  }, [canListStudents, queryString]);

  useEffect(() => {
    if (!canListStudents) return;
    const timer = setTimeout(() => {
      fetchSuggestions();
    }, 150);
    return () => clearTimeout(timer);
  }, [canListStudents, search]);

  const downloadBlob = (blob: BlobPart, filename: string) => {
    const url = window.URL.createObjectURL(new Blob([blob]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleExport = async (format: "csv" | "excel" = "csv") => {
    if (!user?.schoolId) {
      toast.error("Ecole introuvable pour l'export.");
      return;
    }

    try {
      const params = new URLSearchParams(queryString);
      params.set("schoolId", user.schoolId);
      const endpoint =
        format === "excel"
          ? "/exports/school/students/excel"
          : "/exports/school/students/csv";
      const extension = format === "excel" ? "xls" : "csv";
      const response = await api.get(`${endpoint}?${params.toString()}`, {
        responseType: "blob",
      });
      downloadBlob(
        response.data,
        `etudiants_${new Date().toISOString().split("T")[0]}.${extension}`,
      );
    } catch (error) {
      console.warn("Export etudiants impossible:", error);
      toast.error("Impossible de telecharger la liste des etudiants.");
    }
  };

  const handleStudentStatus = async (student: Student) => {
    const isArchiving = student.status === "ACTIVE";
    const confirmed = window.confirm(
      isArchiving
        ? `Archiver ${student.name} ? Cet eleve ne doit plus avoir d'inscription active ou suspendue.`
        : `Restaurer ${student.name} ?`,
    );

    if (!confirmed) {
      return;
    }

    try {
      await api.patch(`/students/${student.id}/${isArchiving ? "archive" : "restore"}`);
      toast.success(
        isArchiving ? "Eleve archive avec succes." : "Eleve restaure avec succes.",
      );
      fetchStudents();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          `Impossible de ${isArchiving ? "archiver" : "restaurer"} cet eleve.`,
      );
    }
  };

  const resetFilters = () => {
    setFilters({
      status: "",
      level: "",
      language: "",
      sessionId: "",
      balance: "",
      age: "",
      enrolledSince: "",
    });
    setSort({ sortBy: "name", sortOrder: "asc" });
  };

  if (!canListStudents && !featuresLoading) {
    return (
      <div className="p-6">
        <FeatureLockedMessage
          featureName="Gestion des etudiants"
          description="Votre plan actuel ne permet pas la gestion complete des etudiants. Debloquez cette fonctionnalite pour organiser efficacement vos effectifs."
        />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Gestion des Etudiants</h1>
          <p className="text-slate-500">
            Recherche intelligente, tri par niveau/session et export de la liste.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {canListStudents && (
            <Button
              variant="outline"
              className="h-11 bg-white hover:bg-slate-50 border-slate-200"
              onClick={() => setBulkImportOpen(true)}
            >
              <Upload className="mr-2 h-4 w-4" /> Importer CSV
            </Button>
          )}
          {canExport && (
            <>
              <Button variant="outline" className="h-11 border-slate-200" onClick={() => handleExport("csv")}>
                <Download className="mr-2 h-4 w-4" /> CSV
              </Button>
              <Button variant="outline" className="h-11 border-slate-200" onClick={() => handleExport("excel")}>
                <Download className="mr-2 h-4 w-4" /> Excel
              </Button>
            </>
          )}
          {isEditor && (
            <Button
              className="bg-indigo-600 hover:bg-indigo-700 h-11 px-5 shadow-sm shadow-indigo-100"
              onClick={() => setStudentDialogOpen(true)}
            >
              <Plus className="mr-2 h-5 w-5" /> Nouvel Etudiant
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <div className="xl:col-span-1 space-y-4">
          <Card className="border-slate-200 shadow-sm sticky top-6">
            <CardHeader className="pb-3 border-b border-slate-50 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Filter size={16} className="text-indigo-600" /> Filtres avances
              </CardTitle>
              {!hasAdvancedFilters && <Lock size={14} className="text-amber-500" />}
            </CardHeader>
            <CardContent className={`pt-5 space-y-5 ${!hasAdvancedFilters && "opacity-60 pointer-events-none grayscale-[0.5]"}`}>
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Statut</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={filters.status} onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}>
                  <option value="">Tous les statuts</option>
                  <option value="ACTIVE">Actifs</option>
                  <option value="INACTIVE">Archives</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Langue</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={filters.language} onChange={(e) => setFilters((prev) => ({ ...prev, language: e.target.value }))}>
                  <option value="">Toutes les langues</option>
                  {LANGUAGES.map((language) => (
                    <option key={language} value={language}>{language}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Niveau</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={filters.level} onChange={(e) => setFilters((prev) => ({ ...prev, level: e.target.value }))}>
                  <option value="">Tous les niveaux</option>
                  {LEVELS.map((level) => (
                    <option key={level} value={level}>{level}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Session</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={filters.sessionId} onChange={(e) => setFilters((prev) => ({ ...prev, sessionId: e.target.value }))}>
                  <option value="">Toutes les sessions</option>
                  {sessions.map((session) => (
                    <option key={session.id} value={session.id}>{session.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Solde</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={filters.balance} onChange={(e) => setFilters((prev) => ({ ...prev, balance: e.target.value }))}>
                  <option value="">Tous les soldes</option>
                  <option value="paid">En regle</option>
                  <option value="debt">Debiteur</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Age</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={filters.age} onChange={(e) => setFilters((prev) => ({ ...prev, age: e.target.value }))}>
                  <option value="">Tous les ages</option>
                  <option value="minor">Mineur</option>
                  <option value="adult">Majeur</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Inscription</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={filters.enrolledSince} onChange={(e) => setFilters((prev) => ({ ...prev, enrolledSince: e.target.value }))}>
                  <option value="">Toutes les dates</option>
                  <option value="30d">30 derniers jours</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Tri</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={sort.sortBy} onChange={(e) => setSort((prev) => ({ ...prev, sortBy: e.target.value }))}>
                  <option value="name">Nom</option>
                  <option value="session">Session</option>
                  <option value="level">Niveau</option>
                  <option value="createdAt">Date inscription</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Ordre</label>
                <select className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" value={sort.sortOrder} onChange={(e) => setSort((prev) => ({ ...prev, sortOrder: e.target.value as "asc" | "desc" }))}>
                  <option value="asc">Ascendant</option>
                  <option value="desc">Descendant</option>
                </select>
              </div>

              <Button variant="ghost" className="w-full text-xs text-slate-500 hover:text-indigo-600 font-bold" onClick={resetFilters}>
                Reinitialiser les filtres
              </Button>

              {!hasAdvancedFilters && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/10 backdrop-blur-[1px] p-6 text-center">
                  <Lock size={24} className="text-amber-500 mb-2" />
                  <p className="text-xs font-bold text-slate-900">Fonctionnalite Premium</p>
                  <p className="text-[10px] text-slate-500 mt-1">Passez au plan superieur pour filtrer par langue, niveau et session.</p>
                  <Button size="sm" className="mt-3 h-8 text-[11px] bg-amber-500 hover:bg-amber-600 text-white">
                    Mettre a niveau
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="xl:col-span-3">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b bg-slate-50/50 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Tapez une partie du nom, email ou telephone..."
                  className="pl-10 h-11 border-slate-200 focus:border-indigo-500"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search.trim().length >= 2 && suggestions.length > 0 ? (
                  <div className="absolute z-20 mt-2 w-full rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion.id}
                        type="button"
                        className="w-full px-4 py-3 text-left hover:bg-slate-50 border-b border-slate-100 last:border-b-0"
                        onMouseDown={() => {
                          setSearch(suggestion.name);
                          setSuggestions([]);
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-slate-900">{suggestion.name}</div>
                            <div className="text-xs text-slate-500">
                              {[suggestion.language, suggestion.level, suggestion.sessionName].filter(Boolean).join(" | ") || "Sans inscription recente"}
                            </div>
                          </div>
                          <Badge className={`${suggestion.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-700"} border-0`}>
                            {suggestion.status === "ACTIVE" ? "Actif" : "Archive"}
                          </Badge>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 border-none font-bold px-3">
                  {students.length} Etudiants
                </Badge>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 border-b border-slate-100">
                    <TableHead className="font-bold text-slate-400 text-[11px] uppercase pl-6 pr-4 h-12">Etudiant</TableHead>
                    <TableHead className="font-bold text-slate-400 text-[11px] uppercase px-4 h-12">Session / Niveau</TableHead>
                    <TableHead className="font-bold text-slate-400 text-[11px] uppercase px-4 h-12">Contact</TableHead>
                    <TableHead className="font-bold text-slate-400 text-[11px] uppercase px-4 h-12">Solde</TableHead>
                    <TableHead className="font-bold text-slate-400 text-[11px] uppercase px-4 h-12">Statut</TableHead>
                    <TableHead className="font-bold text-slate-400 text-[11px] uppercase pl-4 pr-6 h-12 text-right"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    Array.from({ length: 5 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell className="pl-6"><Skeleton className="h-10 w-40" /></TableCell>
                        <TableCell><Skeleton className="h-6 w-32" /></TableCell>
                        <TableCell><Skeleton className="h-10 w-28" /></TableCell>
                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                        <TableCell className="pr-6"><Skeleton className="h-8 w-8 rounded-full ml-auto" /></TableCell>
                      </TableRow>
                    ))
                  ) : students.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-64 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-500">
                          <Users className="h-12 w-12 mb-4 opacity-20 text-indigo-200" />
                          <p className="font-medium">Aucun etudiant trouve.</p>
                          <p className="text-xs opacity-60 mt-1">Essayez d'ajuster vos filtres ou votre recherche.</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    students.map((student) => {
                      const totalBalance =
                        student.enrollments?.reduce((acc, enrollment) => acc + (enrollment.balance || 0), 0) || 0;

                      return (
                        <TableRow key={student.id} className="hover:bg-slate-50/30 transition-colors group">
                          <TableCell className="pl-6">
                            <div className="flex items-center gap-3">
                              <div className="h-9 w-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-xs uppercase border border-white shadow-sm">
                                {student.name.substring(0, 2)}
                              </div>
                              <div>
                                <Link href={`/dashboard/students/${student.id}`} className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                                  {student.name}
                                </Link>
                                <div className="text-[11px] text-slate-400">
                                  Cree le {new Date(student.createdAt).toLocaleDateString("fr-FR")}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1.5 min-w-[170px]">
                              {student.enrollments?.length ? (
                                student.enrollments.slice(0, 2).map((enrollment) => (
                                  <Badge key={enrollment.id} variant="secondary" className="bg-slate-100 text-slate-600 text-[10px] py-0 px-1.5 h-5 border-none">
                                    {(enrollment.session?.name || "Sans session")} | {enrollment.level}
                                  </Badge>
                                ))
                              ) : (
                                <span className="text-[11px] text-slate-400 italic">Aucune</span>
                              )}
                              {student.enrollments && student.enrollments.length > 2 ? (
                                <span className="text-[10px] text-slate-400">+{student.enrollments.length - 2}</span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              {student.email ? (
                                <div className="flex items-center text-[11px] text-slate-500 font-medium">
                                  <Mail className="h-3 w-3 mr-1.5 opacity-60 text-indigo-400" /> {student.email}
                                </div>
                              ) : null}
                              {student.phone ? (
                                <div className="flex items-center text-[11px] text-slate-500 font-medium tracking-tight">
                                  <Phone className="h-3 w-3 mr-1.5 opacity-60 text-emerald-400" /> {student.phone}
                                </div>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              <span className="text-sm font-bold text-slate-700">
                                {totalBalance.toLocaleString("fr-FR")} F
                              </span>
                              {totalBalance > 0 ? (
                                <Badge className="bg-red-50 text-red-600 hover:bg-red-100 border-none text-[9px] py-0 px-1 font-bold">DEBITEUR</Badge>
                              ) : (
                                <Badge className="bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border-none text-[9px] py-0 px-1 font-bold">EN REGLE</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={`text-[10px] px-1.5 py-0 h-5 border-0 font-bold ${student.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                              {student.status === "ACTIVE" ? "ACTIF" : "ARCHIVE"}
                            </Badge>
                          </TableCell>
                          <TableCell className="pr-6 text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white border-transparent hover:border-slate-200">
                                  <MoreVertical className="h-4 w-4 text-slate-400" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48 shadow-lg border-slate-200">
                                <DropdownMenuItem asChild className="text-xs font-semibold py-2">
                                  <Link href={`/dashboard/students/${student.id}`}>
                                    <Activity className="mr-2 h-3.5 w-3.5 text-indigo-500" /> Profil complet
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem className="text-xs font-semibold py-2">
                                  <CreditCard className="mr-2 h-3.5 w-3.5 text-emerald-500" /> Encaisser paiement
                                </DropdownMenuItem>
                                {isEditor ? (
                                  <>
                                    <DropdownMenuItem className="text-xs font-semibold py-2">
                                      <Settings className="mr-2 h-3.5 w-3.5 text-slate-500" /> Modifier infos
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      className={`text-xs font-semibold py-2 ${student.status === "ACTIVE" ? "text-red-600" : "text-emerald-700"}`}
                                      onClick={() => handleStudentStatus(student)}
                                    >
                                      <XCircle className="mr-2 h-3.5 w-3.5" /> {student.status === "ACTIVE" ? "Archiver l'eleve" : "Restaurer l'eleve"}
                                    </DropdownMenuItem>
                                  </>
                                ) : null}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </div>

      <StudentDialog open={studentDialogOpen} onOpenChange={setStudentDialogOpen} onSuccess={fetchStudents} />
      <BulkImportDialog open={bulkImportOpen} onOpenChange={setBulkImportOpen} onSuccess={fetchStudents} />
    </div>
  );
}
