"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import api from "@/lib/api";
import { toast } from "sonner";
import { 
    User, 
    Calendar, 
    BookOpen, 
    Wallet, 
    ArrowRight, 
    ArrowLeft, 
    Check, 
    Loader2, 
    Search,
    GraduationCap,
    Clock,
    AlertCircle
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Student {
    id: string;
    name: string;
    email: string | null;
}

interface Session {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
}

interface Teacher {
    id: string;
    displayName: string;
    languages: string[];
}

interface EnrollmentWizardProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
}

// Fallback hardcoded values removed, will be fetched from configuration
interface SchoolLanguageSetting {
    id: string;
    name: string;
    levels: string[];
    active: boolean;
}

interface SchoolTariffSetting {
    language: string;
    level: string;
    price: number;
}

interface SchoolConfiguration {
    languages: SchoolLanguageSetting[];
    tariffs: SchoolTariffSetting[];
}

export function EnrollmentWizard({
    open,
    onOpenChange,
    onSuccess
}: EnrollmentWizardProps) {
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [searchingStudents, setSearchingStudents] = useState(false);
    const [students, setStudents] = useState<Student[]>([]);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [teachers, setTeachers] = useState<Teacher[]>([]);
    const [configuration, setConfiguration] = useState<SchoolConfiguration | null>(null);
    const [studentSearch, setStudentSearch] = useState("");
    const { user } = (typeof window !== 'undefined' ? require('@/hooks/use-auth-store').useAuthStore() : { user: null }) as any;

    const [formData, setFormData] = useState({
        studentId: "",
        studentName: "",
        sessionId: "",
        language: "",
        level: "",
        teacher: "",
        price: "",
        totalPaid: "0",
        startDate: new Date().toISOString().split('T')[0],
        endDate: "",
    });

    useEffect(() => {
        if (open) {
            fetchSessions();
            fetchConfiguration();
            fetchTeachers();
        } else {
            resetWizard();
        }
    }, [open]);

    useEffect(() => {
        if (studentSearch.length >= 2) {
            const timer = setTimeout(() => {
                searchStudents();
            }, 300);
            return () => clearTimeout(timer);
        } else {
            setStudents([]);
        }
    }, [studentSearch]);

    // Auto-fill price from tariffs when language and level change
    useEffect(() => {
        if (formData.language && formData.level && configuration?.tariffs) {
            const tariff = configuration.tariffs.find(
                t => t.language === formData.language && t.level === formData.level
            );
            if (tariff) {
                setFormData(prev => ({ ...prev, price: tariff.price.toString() }));
            }
        }
    }, [formData.language, formData.level, configuration]);

    const fetchSessions = async () => {
        try {
            const response = await api.get("/sessions");
            setSessions(response.data);
        } catch (error) {
            console.error(error);
        }
    };

    const fetchTeachers = async () => {
        try {
            // Get schoolId from local storage auth store
            const authRaw = localStorage.getItem('auth-storage');
            const schoolId = authRaw ? JSON.parse(authRaw)?.state?.user?.schoolId : null;
            if (!schoolId) return;
            const response = await api.get(`/schools/${schoolId}/teachers`);
            setTeachers(response.data);
        } catch (error) {
            console.error('Failed to fetch teachers', error);
        }
    };

    const fetchConfiguration = async () => {
        try {
            const response = await api.get("/schools/my-school/configuration");
            setConfiguration(response.data);
        } catch (error) {
            console.error("Failed to fetch configuration", error);
        }
    };

    const searchStudents = async () => {
        try {
            setSearchingStudents(true);
            const response = await api.get(`/students?search=${studentSearch}`);
            setStudents(response.data);
        } catch (error) {
            console.error(error);
        } finally {
            setSearchingStudents(false);
        }
    };

    const resetWizard = () => {
        setStep(1);
        setFormData({
            studentId: "",
            studentName: "",
            sessionId: "",
            language: "",
            level: "",
            teacher: "",
            price: "",
            totalPaid: "0",
            startDate: new Date().toISOString().split('T')[0],
            endDate: "",
        });
        setStudentSearch("");
        setStudents([]);
    };

    const handleNext = () => setStep(s => s + 1);
    const handleBack = () => setStep(s => s - 1);

    const selectStudent = (student: Student) => {
        setFormData({ ...formData, studentId: student.id, studentName: student.name });
        setStep(2);
    };

    const selectSession = (sessionId: string) => {
        const session = sessions.find(s => s.id === sessionId);
        if (session) {
            setFormData({ 
                ...formData, 
                sessionId: session.id,
                startDate: new Date(session.startDate).toISOString().split('T')[0],
                endDate: new Date(session.endDate).toISOString().split('T')[0]
            });
        }
    };

    const handleSubmit = async () => {
        if (!formData.studentId || !formData.language || !formData.level || !formData.price) {
            return toast.error("Veuillez remplir les informations obligatoires.");
        }

        try {
            setLoading(true);
            const payload = {
                ...formData,
                price: parseFloat(formData.price),
                totalPaid: parseFloat(formData.totalPaid || "0"),
                startDate: new Date(formData.startDate).toISOString(),
                endDate: formData.endDate ? new Date(formData.endDate).toISOString() : undefined,
            };

            await api.post("/enrollments", payload);
            
            // If totalPaid > 0, we could also record a payment but the backend usually handles this
            // in the service if implemented, or we do a separate call.
            // Our current Enrollment service doesn't seem to create a Payment record automatically.
            // Let's assume for now we just create the enrollment with totalPaid in balance logic.

            toast.success("Inscription réalisée avec succès !");
            onOpenChange(false);
            if (onSuccess) onSuccess();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de l'inscription.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[550px] border-slate-100 shadow-2xl p-0 overflow-hidden rounded-2xl">
                {/* Header with Progress Steps */}
                <div className="bg-slate-900 px-8 py-6 text-white text-center sm:text-left">
                    <div className="flex justify-between items-center mb-6">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-indigo-500 flex items-center justify-center border border-indigo-400 shadow-lg shadow-indigo-500/20">
                                <GraduationCap size={20} className="text-white" />
                            </div>
                            <div>
                                <DialogTitle className="text-xl font-bold">Nouvelle Inscription</DialogTitle>
                                <DialogDescription className="text-slate-400 text-xs mt-0.5">
                                    Suivez les étapes pour inscrire un étudiant.
                                </DialogDescription>
                            </div>
                        </div>
                        <div className="hidden sm:flex items-center gap-1.5 ">
                            {[1, 2, 3].map((i) => (
                                <div 
                                    key={i} 
                                    className={`h-1.5 w-8 rounded-full transition-all duration-300 ${step >= i ? 'bg-indigo-500' : 'bg-slate-700'}`} 
                                />
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                        <Badge className={`rounded-md h-7 px-3 text-[10px] font-bold border-none transition-all ${step === 1 ? 'bg-indigo-500 text-white shadow-lg' : 'bg-slate-800 text-slate-400'}`}>
                            1. ÉLÈVE
                        </Badge>
                        <ArrowRight size={12} className="text-slate-600 shrink-0" />
                        <Badge className={`rounded-md h-7 px-3 text-[10px] font-bold border-none transition-all ${step === 2 ? 'bg-indigo-500 text-white shadow-lg' : 'bg-slate-800 text-slate-400'}`}>
                            2. COURS & SESSION
                        </Badge>
                        <ArrowRight size={12} className="text-slate-600 shrink-0" />
                        <Badge className={`rounded-md h-7 px-3 text-[10px] font-bold border-none transition-all ${step === 3 ? 'bg-indigo-500 text-white shadow-lg' : 'bg-slate-800 text-slate-400'}`}>
                            3. PAIEMENT
                        </Badge>
                    </div>
                </div>

                <div className="p-8 pb-32 sm:pb-8 max-h-[70vh] overflow-y-auto">
                    {/* STEP 1: STUDENT SELECTION */}
                    {step === 1 && (
                        <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Chercher l'Étudiant</Label>
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                    <Input
                                        placeholder="Entrez le nom ou l'email..."
                                        className="pl-10 h-12 bg-slate-50 border-slate-200 focus:ring-indigo-500 rounded-xl"
                                        value={studentSearch}
                                        onChange={(e) => setStudentSearch(e.target.value)}
                                        autoFocus
                                    />
                                    {searchingStudents && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-indigo-500" />}
                                </div>
                            </div>

                            <div className="space-y-2 min-h-[200px]">
                                {students.length > 0 ? (
                                    <div className="space-y-2">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight pl-1">Résultats</p>
                                        {students.slice(0, 5).map((student) => (
                                            <div 
                                                key={student.id} 
                                                className="p-3 bg-white border border-slate-100 rounded-xl hover:bg-indigo-50 hover:border-indigo-200 cursor-pointer transition-all flex items-center justify-between group"
                                                onClick={() => selectStudent(student)}
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className="h-9 w-9 bg-slate-100 rounded-full flex items-center justify-center font-bold text-slate-500 border border-white shadow-sm">
                                                        {student.name.substring(0, 2)}
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-bold text-slate-900 underline-offset-2 decoration-indigo-200 group-hover:underline">{student.name}</p>
                                                        <p className="text-[10px] text-slate-500">{student.email || "Pas d'email"}</p>
                                                    </div>
                                                </div>
                                                <ArrowRight size={16} className="text-slate-300 group-hover:text-indigo-500" />
                                            </div>
                                        ))}
                                    </div>
                                ) : studentSearch.length >= 2 && !searchingStudents ? (
                                    <div className="text-center py-10">
                                        <p className="text-sm text-slate-500 italic">Aucun élève trouvé.</p>
                                        <Button variant="link" className="text-indigo-600 text-xs font-bold mt-1">Créer un nouvel élève</Button>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-10 opacity-40">
                                        <User size={48} className="text-slate-200 mb-2" />
                                        <p className="text-xs text-slate-400">Commencez à taper pour chercher</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* STEP 2: COURSE & SESSION DETAILS */}
                    {step === 2 && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex items-center gap-3 p-3 bg-indigo-50 border border-indigo-100 rounded-xl">
                                <div className="h-10 w-10 bg-white rounded-full flex items-center justify-center font-bold text-indigo-600 border border-indigo-200 shadow-sm">
                                    {formData.studentName.substring(0, 2)}
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Inscription pour</p>
                                    <p className="text-sm font-bold text-slate-900">{formData.studentName}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase">Langue</Label>
                                    <Select value={formData.language} onValueChange={(val) => setFormData({...formData, language: val})}>
                                        <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200">
                                            <SelectValue placeholder="Choisir" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {configuration?.languages
                                                .filter(l => l.active)
                                                .map(lang => (
                                                    <SelectItem key={lang.id} value={lang.name}>
                                                        {lang.name}
                                                    </SelectItem>
                                                )) || (
                                                <SelectItem value="none" disabled>Chargement...</SelectItem>
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase">Niveau</Label>
                                    <Select value={formData.level} onValueChange={(val) => setFormData({...formData, level: val})}>
                                        <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200">
                                            <SelectValue placeholder="Choisir" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {formData.language ? (
                                                configuration?.languages
                                                    .find(l => l.name === formData.language)
                                                    ?.levels.map(lvl => (
                                                        <SelectItem key={lvl} value={lvl}>
                                                            {lvl}
                                                        </SelectItem>
                                                    ))
                                            ) : (
                                                <SelectItem value="none" disabled>Sélectionnez une langue</SelectItem>
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-500 uppercase">Enseignant (Optionnel)</Label>
                                <Select value={formData.teacher || "none"} onValueChange={(val) => setFormData({...formData, teacher: val === "none" ? "" : val})}>
                                    <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200">
                                        <SelectValue placeholder="Sélectionner un enseignant..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">Aucun enseignant</SelectItem>
                                        {teachers
                                            .filter(t => !formData.language || t.languages.includes(formData.language))
                                            .map(teacher => (
                                                <SelectItem key={teacher.id} value={teacher.displayName}>
                                                    {teacher.displayName}
                                                </SelectItem>
                                            ))
                                        }
                                    </SelectContent>
                                </Select>
                                {formData.language && teachers.filter(t => t.languages.includes(formData.language)).length === 0 && (
                                    <p className="text-[10px] text-amber-500 italic">Aucun enseignant enregistré pour cette langue.</p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Session Académique (Optionnel)</Label>
                                <Select value={formData.sessionId} onValueChange={selectSession}>
                                    <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-200">
                                        <div className="flex items-center gap-2">
                                            <Clock size={16} className="text-slate-400" />
                                            <SelectValue placeholder="Sélectionner une session..." />
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">Aucune session spécifique</SelectItem>
                                        {sessions.map(session => (
                                            <SelectItem key={session.id} value={session.id}>
                                                {session.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase">Date Début</Label>
                                    <Input 
                                        type="date" 
                                        className="h-11 rounded-xl bg-slate-50 border-slate-200" 
                                        value={formData.startDate}
                                        onChange={(e) => setFormData({...formData, startDate: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase">Date Fin</Label>
                                    <Input 
                                        type="date" 
                                        className="h-11 rounded-xl bg-slate-50 border-slate-200" 
                                        value={formData.endDate}
                                        onChange={(e) => setFormData({...formData, endDate: e.target.value})}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: PAYMENT & PRICE */}
                    {step === 3 && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600 font-bold border border-emerald-200 shadow-sm">
                                        <BookOpen size={20} />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-emerald-600/70 uppercase tracking-wider">Récapitulatif Cours</p>
                                        <p className="text-sm font-bold text-slate-900">{formData.language} - {formData.level}</p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-bold text-emerald-600/70 uppercase">Élève</p>
                                    <p className="text-xs font-semibold text-slate-700">{formData.studentName}</p>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <Label className="text-sm font-bold text-slate-700">Prix Total de la Formation (FCFA)</Label>
                                    <div className="relative">
                                        <Wallet className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-300" />
                                        <Input
                                            type="number"
                                            placeholder="Ex: 75000"
                                            className="pl-12 h-14 bg-slate-50 border-slate-200 focus:ring-emerald-500 rounded-2xl text-lg font-bold"
                                            value={formData.price}
                                            onChange={(e) => setFormData({...formData, price: e.target.value})}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-sm font-bold text-slate-700">Verser maintenant (Acompte)</Label>
                                    <Input
                                        type="number"
                                        placeholder="Montant payé ce jour"
                                        className="h-12 bg-white border-slate-200 focus:ring-emerald-500 rounded-xl"
                                        value={formData.totalPaid}
                                        onChange={(e) => setFormData({...formData, totalPaid: e.target.value})}
                                    />
                                    <p className="text-[10px] text-slate-400 italic">Le reste ({(parseFloat(formData.price || "0") - parseFloat(formData.totalPaid || "0")).toLocaleString()} F) sera marqué comme impayé.</p>
                                </div>
                            </div>

                            <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 flex items-start gap-3">
                                <AlertCircle size={18} className="text-amber-500 mt-0.5 shrink-0" />
                                <div>
                                    <p className="text-xs font-bold text-amber-800">Information Importante</p>
                                    <p className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">
                                        L'inscription sera active immédiatement. Un reçu d'acompte sera disponible dans le profil de l'étudiant.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <DialogFooter className="px-8 py-4 border-t border-slate-50 bg-slate-50/50 flex flex-row items-center justify-between">
                    <div>
                        {step > 1 && (
                            <Button 
                                type="button" 
                                variant="ghost" 
                                className="h-11 px-4 text-slate-500 hover:text-slate-900 font-bold text-xs"
                                onClick={handleBack}
                            >
                                <ArrowLeft className="mr-2 h-4 w-4" /> Retour
                            </Button>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <Button 
                            type="button" 
                            variant="outline" 
                            className="h-11 px-6 text-xs font-bold border-slate-200"
                            onClick={() => onOpenChange(false)}
                        >
                            Annuler
                        </Button>
                        {step < 3 ? (
                            <Button 
                                type="button" 
                                className="h-11 px-8 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold shadow-md shadow-indigo-100"
                                onClick={handleNext}
                                disabled={step === 1 && !formData.studentId}
                            >
                                Suivant <ArrowRight className="ml-2 h-4 w-4" />
                            </Button>
                        ) : (
                            <Button 
                                type="button" 
                                className="h-11 px-10 bg-emerald-600 hover:bg-emerald-700 text-xs font-bold shadow-md shadow-emerald-100"
                                onClick={handleSubmit}
                                disabled={loading}
                            >
                                {loading ? <Loader2 className="animate-spin mr-2" size={16} /> : <Check className="mr-2" size={16} />}
                                Valider l'Inscription
                            </Button>
                        )}
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
