"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { CheckCircle, Lock, Edit2, Users, TrendingUp, School, BarChart2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

/* ─── TYPES ───────────────────────────────────────────────── */
interface Plan {
    id: string;
    name: string;
    priceMonth: number;
    maxUsers: number | null;
    maxStudents: number | null;
    maxStorageGb: number | null;
    isRecommended?: boolean;
    isActive?: boolean;
    activeSchoolsCount?: number;
    trialSchoolsCount?: number;
    mrr?: number;
    features: Record<string, boolean>;
}

/* ─── 18 FONCTIONNALITÉS EXACTES ─────────────────────────── */
const ALL_FEATURES = [
    { key: "students_crud", label: "Gestion élèves (CRUD)" },
    { key: "enrollments", label: "Gestion inscriptions" },
    { key: "payments", label: "Enregistrement paiements" },
    { key: "receipts_pdf", label: "Génération reçus PDF" },
    { key: "exports_csv", label: "Exports CSV/Excel" },
    { key: "notifications_inapp", label: "Notifications in-app" },
    { key: "advanced_filters", label: "Filtres avancés" },
    { key: "smart_search", label: "Recherche intelligente" },
    { key: "reporting_charts", label: "Reporting & graphiques" },
    { key: "notifications_email", label: "Notifications email" },
    { key: "notifications_whatsapp", label: "Notifications WhatsApp" },
    { key: "auto_backups", label: "Sauvegardes automatiques" },
    { key: "audit_logs", label: "Audit logs complet" },
    { key: "certificates_pdf", label: "Certificats PDF" },
    { key: "branding_custom", label: "Branding personnalisé" },
    { key: "templates_custom", label: "Templates personnalisables" },
    { key: "exports_pdf", label: "Export PDF rapports" },
    { key: "priority_support", label: "Support prioritaire (<4h)" },
];

/* ─── HELPERS ─────────────────────────────────────────────── */
function fmt(n: number) {
    return (n ?? 0).toLocaleString("fr-CM") + " FCFA";
}

function badgeClass(name: string) {
    const n = name?.toUpperCase();
    if (n === "BASIC") return "bg-sky-100 text-sky-800";
    if (n === "PRO") return "bg-violet-100 text-violet-800";
    if (n === "PREMIUM") return "bg-indigo-100 text-indigo-800";
    return "bg-slate-100 text-slate-800";
}

/* ═══════════════════════════════════════════════════════════ */
export default function PlansPage() {
    const router = useRouter();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [loading, setLoading] = useState(true);
    const [editPlan, setEditPlan] = useState<Plan | null>(null);
    const [saving, setSaving] = useState(false);
    const [features, setFeatures] = useState<Record<string, boolean>>({});
    const [usageWarnings, setUsageWarnings] = useState<Record<string, number>>({});
    const [actionPlanId, setActionPlanId] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [formPrice, setFormPrice] = useState(0);
    const [formMaxUsers, setFormMaxUsers] = useState<number>(1);
    const [formMaxStudents, setFormMaxStudents] = useState<number | null>(null);
    const [formStorageGb, setFormStorageGb] = useState<number>(1);

    /* ── Fetch plans ─────────────────────────────────────────── */
    const fetchPlans = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get("/plans");
            setPlans(Array.isArray(res.data) ? res.data : []);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchPlans(); }, [fetchPlans]);

    /* ── Open edit modal ─────────────────────────────────────── */
    function openEdit(plan: Plan) {
        setEditPlan(plan);
        setFormPrice(plan.priceMonth);
        setFormMaxUsers(plan.maxUsers ?? 1);
        setFormMaxStudents(plan.maxStudents);
        setFormStorageGb(plan.maxStorageGb ?? 1);
        const f: Record<string, boolean> = {};
        ALL_FEATURES.forEach(feat => { f[feat.key] = plan.features?.[feat.key] ?? false; });
        setFeatures(f);
        setUsageWarnings({});
    }

    /* ── Toggle feature ─────────────────────────────────────── */
    async function handleToggle(key: string, newVal: boolean) {
        const wasActive = features[key] === true;
        setFeatures(prev => ({ ...prev, [key]: newVal }));
        // If disabling an active feature → fetch usage
        if (wasActive && !newVal && editPlan) {
            try {
                const res = await api.get(`/plans/${editPlan.id}/feature-usage?feature=${key}`);
                if (res.data.count > 0) {
                    setUsageWarnings(prev => ({ ...prev, [key]: res.data.count }));
                } else {
                    setUsageWarnings(prev => { const n = { ...prev }; delete n[key]; return n; });
                }
            } catch { /* ignore */ }
        } else {
            // Removing warning if re-enabled
            setUsageWarnings(prev => { const n = { ...prev }; delete n[key]; return n; });
        }
    }

    /* ── Save edit ───────────────────────────────────────────── */
    async function saveEdit() {
        if (!editPlan) return;
        setSaving(true);
        try {
            await api.patch(`/plans/${editPlan.id}`, {
                priceMonth: formPrice,
                maxUsers: formMaxUsers,
                maxStudents: formMaxStudents,
                maxStorageGb: formStorageGb,
                features,
            });
            setEditPlan(null);
            fetchPlans();
        } catch (e) {
            console.error(e);
        } finally {
            setSaving(false);
        }
    }

    /* ── Global KPIs ─────────────────────────────────────────── */
    async function duplicatePlan(plan: Plan) {
        try {
            setActionError(null);
            setActionPlanId(plan.id);
            await api.post(`/plans/${plan.id}/duplicate`);
            await fetchPlans();
        } catch (e: any) {
            console.error(e);
            setActionError(e?.response?.data?.message || "Impossible de dupliquer le plan.");
        } finally {
            setActionPlanId(null);
        }
    }

    async function togglePlanStatus(plan: Plan) {
        try {
            setActionError(null);
            setActionPlanId(plan.id);

            if (plan.isActive) {
                const impactRes = await api.get(`/plans/${plan.id}/impact`);
                const impact = impactRes.data;
                const confirmed = window.confirm(
                    `Desactiver ${plan.name} ?\n\nEcoles impactees immediatement: ${impact?.immediateImpactSchools ?? 0}\nEcoles actives: ${impact?.activeSchoolsCount ?? 0}\nEcoles en essai: ${impact?.trialSchoolsCount ?? 0}`
                );
                if (!confirmed) return;
                await api.patch(`/plans/${plan.id}/deactivate`);
            } else {
                await api.patch(`/plans/${plan.id}/activate`);
            }

            await fetchPlans();
        } catch (e: any) {
            console.error(e);
            setActionError(e?.response?.data?.message || "Impossible de modifier le statut du plan.");
        } finally {
            setActionPlanId(null);
        }
    }

    const totalMrr = plans.reduce((s, p) => s + (p.mrr ?? 0), 0);
    const totalActive = plans.reduce((s, p) => s + (p.activeSchoolsCount ?? 0), 0);
    const totalTrial = plans.reduce((s, p) => s + (p.trialSchoolsCount ?? 0), 0);

    /* ═══════════════════════════════════════════════════════════ */
    return (
        <div style={{ fontFamily: "Inter, system-ui, sans-serif" }} className="space-y-10 pb-16">

            {/* ── HEADER ────────────────────────────────────────────── */}
            <div>
                <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Plans d'abonnement</h1>
                <p className="text-slate-500 mt-1 text-sm">Devise exclusive : <strong>FCFA</strong>. Gérez les offres BASIC, PRO et PREMIUM.</p>
                {actionError && (
                    <p className="mt-3 text-sm text-red-600 font-semibold">{actionError}</p>
                )}
            </div>

            {/* ── KPI STRIP ─────────────────────────────────────────── */}
            <div className="grid grid-cols-3 gap-5">
                {[
                    { icon: <TrendingUp size={18} className="text-white" />, label: "MRR Total", value: fmt(totalMrr), color: "bg-indigo-600" },
                    { icon: <School size={18} className="text-white" />, label: "Écoles actives", value: `${totalActive} école(s)`, color: "bg-emerald-600" },
                    { icon: <BarChart2 size={18} className="text-white" />, label: "En essai", value: `${totalTrial} école(s)`, color: "bg-amber-500" },
                ].map((k) => (
                    <div key={k.label} className="bg-white border border-slate-100 rounded-2xl shadow-sm p-5 flex items-center gap-4">
                        <div className={`${k.color} w-10 h-10 rounded-xl flex items-center justify-center shrink-0`}>{k.icon}</div>
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{k.label}</p>
                            <p className="text-lg font-extrabold text-slate-900 leading-tight">{k.value}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* ── LOADING ───────────────────────────────────────────── */}
            {loading && (
                <div className="flex items-center justify-center h-48">
                    <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                    <p className="ml-4 text-slate-400 font-medium">Chargement des plans…</p>
                </div>
            )}

            {/* ╔═══════════════════════════════════════════════════════╗ */}
            {/* ║   PARTIE A — 3 CARTES CÔTE À CÔTE                   ║ */}
            {/* ╚═══════════════════════════════════════════════════════╝ */}
            {!loading && (
                <div className="grid grid-cols-3 gap-6">
                    {plans.map((plan) => (
                        <div
                            key={plan.id}
                            className="bg-white border border-slate-100 rounded-3xl shadow-md flex flex-col overflow-hidden relative hover:shadow-xl transition-shadow duration-300"
                        >
                            {/* Badge RECOMMANDÉ (PREMIUM) */}
                            {plan.isRecommended && (
                                <div className="absolute top-4 right-4 z-10">
                                    <span className="bg-amber-400 text-amber-900 text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow">
                                        ⭐ Recommandé
                                    </span>
                                </div>
                            )}

                            {/* En-tête carte */}
                            <div className="p-7 border-b border-slate-50">
                                {/* Badge nom du plan */}
                                <span className={`text-[11px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full ${badgeClass(plan.name)}`}>
                                    {plan.name}
                                </span>
                                <span className={`ml-2 text-[10px] font-bold px-2 py-1 rounded-full ${plan.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                                    {plan.isActive ? "ACTIF" : "INACTIF"}
                                </span>

                                {/* Prix */}
                                <div className="mt-5">
                                    <span className="text-4xl font-black text-slate-900 tracking-tight">
                                        {(plan.priceMonth || 0).toLocaleString("fr-CM")}
                                    </span>
                                    <span className="text-sm text-slate-500 font-semibold ml-1.5">FCFA / mois</span>
                                </div>

                                {/* Stats */}
                                <ul className="mt-5 space-y-1.5">
                                    <li className="text-xs text-slate-600 font-semibold flex items-center gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                        {plan.activeSchoolsCount ?? 0} école(s) active(s)
                                    </li>
                                    <li className="text-xs text-slate-600 font-semibold flex items-center gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                                        MRR : {fmt(plan.mrr ?? 0)}
                                    </li>
                                    <li className="text-xs text-slate-600 font-semibold flex items-center gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                                        {plan.trialSchoolsCount ?? 0} en essai
                                    </li>
                                </ul>
                            </div>

                            {/* Limites */}
                            <div className="px-7 py-4 bg-slate-50/60 border-b border-slate-100 flex gap-4 text-xs font-semibold text-slate-600">
                                <span>👤 {plan.maxUsers ?? 1} user(s)</span>
                                <span>🎓 {plan.maxStudents ? plan.maxStudents.toLocaleString("fr-CM") : "Illimité"}</span>
                                <span>💾 {plan.maxStorageGb ?? 1} Go</span>
                            </div>

                            {/* Fonctionnalités */}
                            <div className="px-7 py-5 flex-1 space-y-2.5">
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">Fonctionnalités</p>
                                {ALL_FEATURES.map((f) => (
                                    <div key={f.key} className="flex items-center justify-between gap-2">
                                        <span className={`text-[12px] font-medium ${plan.features[f.key] ? "text-slate-700" : "text-slate-300 line-through"}`}>
                                            {f.label}
                                        </span>
                                        {plan.features[f.key]
                                            ? <CheckCircle size={14} className="text-green-500 shrink-0" />
                                            : <Lock size={12} className="text-gray-400 shrink-0" />
                                        }
                                    </div>
                                ))}
                            </div>

                            {/* Actions */}
                            <div className="px-7 py-5 border-t border-slate-100 grid grid-cols-2 gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5 text-xs font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                    onClick={() => openEdit(plan)}
                                >
                                    <Edit2 size={12} /> Modifier
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5 text-xs font-bold border-slate-200 text-slate-600 hover:bg-slate-50"
                                    onClick={() => router.push(`/dashboard/plans/${plan.id}/schools`)}
                                >
                                    <Users size={12} /> {plan.activeSchoolsCount ?? 0} écoles
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={actionPlanId === plan.id}
                                    className="gap-1.5 text-xs font-bold border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                                    onClick={() => duplicatePlan(plan)}
                                >
                                    {actionPlanId === plan.id ? "..." : "Dupliquer"}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={actionPlanId === plan.id}
                                    onClick={() => togglePlanStatus(plan)}
                                    className={`gap-1.5 text-xs font-bold ${plan.isActive
                                        ? "border-red-200 text-red-600 hover:bg-red-50"
                                        : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                        }`}
                                >
                                    {actionPlanId === plan.id ? "..." : plan.isActive ? "Désactiver" : "Activer"}
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ╔═══════════════════════════════════════════════════════╗ */}
            {/* ║   PARTIE B — TABLEAU COMPARATIF 4 COLONNES           ║ */}
            {/* ╚═══════════════════════════════════════════════════════╝ */}
            {!loading && plans.length > 0 && (
                <div className="bg-white rounded-3xl border border-slate-100 shadow-md overflow-hidden">
                    <div className="px-8 py-6 bg-slate-50 border-b border-slate-100">
                        <h2 className="text-xl font-extrabold text-slate-800">Tableau comparatif des plans</h2>
                        <p className="text-sm text-slate-500 mt-0.5">Les données viennent de l'API en temps réel.</p>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200">
                                    {/* Colonne 1: Fonctionnalité */}
                                    <th className="text-left px-8 py-4 font-bold text-slate-600 w-64 text-xs uppercase tracking-wider">
                                        Fonctionnalité
                                    </th>
                                    {/* Colonnes 2-4: Plans dynamiques */}
                                    {plans.map((p) => (
                                        <th key={p.id} className="px-6 py-4 text-center font-bold text-slate-700 border-l border-slate-100 min-w-[140px]">
                                            <div className="space-y-1">
                                                <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${badgeClass(p.name)}`}>
                                                    {p.name}
                                                </span>
                                                <p className="text-[11px] font-semibold text-slate-400">
                                                    {(p.priceMonth || 0).toLocaleString("fr-CM")} FCFA/mois
                                                </p>
                                            </div>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {/* Lignes fonctionnalités */}
                                {ALL_FEATURES.map((f, i) => (
                                    <tr key={f.key} className={`border-b border-slate-50 ${i % 2 === 0 ? "bg-white" : "bg-slate-50/40"} hover:bg-indigo-50/30 transition-colors`}>
                                        <td className="px-8 py-3.5 font-semibold text-slate-700 text-sm">
                                            {f.label}
                                        </td>
                                        {plans.map((p) => (
                                            <td key={p.id} className="px-6 py-3.5 text-center border-l border-slate-50">
                                                {(p.features ?? {})[f.key]
                                                    ? <CheckCircle className="mx-auto text-green-500" size={18} />
                                                    : <span className="text-slate-300 font-bold text-lg">✕</span>
                                                }
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                                {/* Ligne: Utilisateurs max */}
                                <tr className="border-b border-slate-200 bg-indigo-50/20">
                                    <td className="px-8 py-4 font-bold text-slate-700">Utilisateurs max</td>
                                    {plans.map((p) => (
                                        <td key={p.id} className="px-6 py-4 text-center border-l border-slate-200 font-extrabold text-indigo-700 text-base">
                                            {p.maxUsers ?? 1}
                                        </td>
                                    ))}
                                </tr>
                                {/* Ligne: Élèves max */}
                                <tr className="border-b border-slate-200 bg-indigo-50/20">
                                    <td className="px-8 py-4 font-bold text-slate-700">Élèves max</td>
                                    {plans.map((p) => (
                                        <td key={p.id} className="px-6 py-4 text-center border-l border-slate-200 font-extrabold text-indigo-700 text-base">
                                            {p.maxStudents ? p.maxStudents.toLocaleString("fr-CM") : "Illimité"}
                                        </td>
                                    ))}
                                </tr>
                                {/* Ligne: Stockage */}
                                <tr className="bg-indigo-50/20">
                                    <td className="px-8 py-4 font-bold text-slate-700">Stockage</td>
                                    {plans.map((p) => (
                                        <td key={p.id} className="px-6 py-4 text-center border-l border-slate-200 font-extrabold text-indigo-700 text-base">
                                            {p.maxStorageGb ?? 1} Go
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ╔═══════════════════════════════════════════════════════╗ */}
            {/* ║   PARTIE C — MODAL MODIFIER                          ║ */}
            {/* ╚═══════════════════════════════════════════════════════╝ */}
            <Dialog open={!!editPlan} onOpenChange={(open) => { if (!open && !saving) setEditPlan(null); }}>
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-extrabold text-slate-900">
                            Modifier le plan <span className={`px-2 py-0.5 rounded-md text-sm ${badgeClass(editPlan?.name ?? "")}`}>{editPlan?.name}</span>
                        </DialogTitle>
                    </DialogHeader>

                    <div className="space-y-8 py-4">
                        {/* ── Paramètres numériques ── */}
                        <div>
                            <p className="text-xs font-black uppercase tracking-widest text-slate-400 mb-4">Prix & Limites</p>
                            <div className="grid grid-cols-2 gap-5">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-600">Prix mensuel (FCFA)</Label>
                                    <Input type="number" value={formPrice} onChange={e => setFormPrice(Number(e.target.value))} className="h-11 font-semibold" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-600">Max utilisateurs</Label>
                                    <Input type="number" value={formMaxUsers} onChange={e => setFormMaxUsers(Number(e.target.value))} className="h-11 font-semibold" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-600">Max élèves (0 = illimité)</Label>
                                    <Input type="number" value={formMaxStudents ?? 0} onChange={e => setFormMaxStudents(Number(e.target.value) || null)} className="h-11 font-semibold" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-600">Stockage (Go)</Label>
                                    <Input type="number" value={formStorageGb} onChange={e => setFormStorageGb(Number(e.target.value))} className="h-11 font-semibold" />
                                </div>
                            </div>
                        </div>

                        {/* ── 18 Toggles ── */}
                        <div>
                            <p className="text-xs font-black uppercase tracking-widest text-slate-400 mb-4">Fonctionnalités — 18 switches</p>
                            <div className="grid grid-cols-1 gap-3">
                                {ALL_FEATURES.map((f) => (
                                    <div key={f.key} className="space-y-1.5">
                                        {/* Toggle row */}
                                        <div className="flex items-center justify-between p-4 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/50 transition-colors">
                                            <span className={`text-sm font-semibold ${features[f.key] ? "text-slate-800" : "text-slate-400"}`}>
                                                {f.label}
                                            </span>
                                            <Switch
                                                checked={features[f.key] ?? false}
                                                onCheckedChange={(val) => handleToggle(f.key, val)}
                                                className="data-[state=checked]:bg-indigo-600"
                                            />
                                        </div>
                                        {/* Warning si désactivation affecte des écoles */}
                                        {!features[f.key] && usageWarnings[f.key] !== undefined && (
                                            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 font-semibold">
                                                ⚠️ {usageWarnings[f.key]} école(s) utilisent cette fonctionnalité. La désactiver les affectera immédiatement.
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="gap-2 pt-4 border-t border-slate-100">
                        <Button variant="outline" onClick={() => setEditPlan(null)}>Annuler</Button>
                        <Button
                            onClick={saveEdit}
                            disabled={saving}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8"
                        >
                            {saving ? "Sauvegarde…" : "Enregistrer les modifications"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
