"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  BookOpen,
  Download,
  ExternalLink,
  Paperclip,
  GraduationCap,
  LifeBuoy,
  MessageSquare,
  Plus,
  Search,
  Send,
  Settings,
  Wallet,
  FileText,
  Users,
} from "lucide-react";

type Role = "SUPER_ADMIN" | "SCHOOL_ADMIN" | "SECRETARY" | "READER";
type TicketStatus = "NEW" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
type TicketPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type TicketCategory = "TECHNIQUE" | "FACTURATION" | "FORMATION" | "FEATURE" | "BUG" | "AUTRE";

type SupportAttachment = {
  id: string;
  fileName: string;
  contentType?: string | null;
  sizeBytes: number;
  createdAt: string;
};

type SupportReply = {
  id: string;
  message: string;
  authorEmail: string;
  authorRole: string;
  createdAt: string;
  attachments: SupportAttachment[];
};

type SupportTicket = {
  id: string;
  schoolId: string;
  schoolName: string;
  subject: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: TicketCategory;
  createdAt: string;
  assignedTo?: string | null;
  updatedAt: string;
  sla?: {
    firstResponseAt?: string | null;
    resolvedAt?: string | null;
    openDurationHours?: number;
    firstResponseHours?: number | null;
    resolutionHours?: number | null;
    firstResponseTargetHours?: number;
    resolutionTargetHours?: number;
    firstResponseBreached?: boolean;
    resolutionBreached?: boolean;
  };
  attachments: SupportAttachment[];
  replies: SupportReply[];
};

type SupportOverview = {
  updatedAt: string;
  stats: {
    total: number;
    open: number;
    inProgress: number;
    resolved30d: number;
    criticalOpen: number;
    unassigned: number;
    slaBreached: number;
    avgFirstResponseHours: number;
    avgResolutionHours: number;
  };
  categories: Array<{ category: TicketCategory; count: number }>;
  priorities: Array<{ priority: TicketPriority; count: number }>;
  slaTargets: {
    standardFirstResponseHours: number;
    standardResolutionHours: number;
    criticalFirstResponseHours: number;
    criticalResolutionHours: number;
  };
};

type SchoolOption = { id: string; name: string };

type SchoolData = {
  id: string;
  name: string;
  contactEmail?: string | null;
  phone?: string | null;
  city?: string | null;
  subscriptionStatus?: string | null;
  plan?: { name?: string | null } | null;
};

type OnboardingPayload = {
  state: { dismissed: string[] };
  progress: { total: number; completed: number; visible: number };
  steps: Array<{
    id: string;
    title: string;
    description: string;
    href: string;
    completed: boolean;
    dismissed: boolean;
  }>;
};

type KnowledgeBaseArticle = {
  id: string;
  title: string;
  category: string;
  summary: string;
  featured: boolean;
};

const statusOptions: TicketStatus[] = ["NEW", "IN_PROGRESS", "RESOLVED", "CLOSED"];
const priorityOptions: TicketPriority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const categoryOptions: TicketCategory[] = ["TECHNIQUE", "FACTURATION", "FORMATION", "FEATURE", "BUG", "AUTRE"];

const quickLinks = [
  { title: "Eleves", href: "/dashboard/students", icon: Users },
  { title: "Inscriptions", href: "/dashboard/enrollments", icon: GraduationCap },
  { title: "Paiements", href: "/dashboard/payments", icon: Wallet },
  { title: "Documents", href: "/dashboard/documents", icon: FileText },
];

const faqItems = [
  "Creez d'abord la fiche eleve, puis l'inscription, puis le paiement.",
  "Une inscription devient soldee quand le total paye atteint le prix total.",
  "Les tickets support sont consultables par les lecteurs, mais repondables seulement par admin/secretaire.",
  "Le branding ecole se regle dans Parametres ecole.",
];

function StatusBadge({ status }: { status: TicketStatus }) {
  const className =
    status === "NEW"
      ? "border-0 bg-amber-100 text-amber-700"
      : status === "IN_PROGRESS"
        ? "border-0 bg-blue-100 text-blue-700"
        : status === "RESOLVED"
          ? "border-0 bg-emerald-100 text-emerald-700"
          : "border-0 bg-slate-200 text-slate-700";
  return <Badge variant="outline" className={className}>{status}</Badge>;
}

function PriorityBadge({ priority }: { priority: TicketPriority }) {
  if (priority === "CRITICAL") return <Badge variant="destructive">CRITICAL</Badge>;
  const className =
    priority === "HIGH"
      ? "border-0 bg-red-100 text-red-700"
      : priority === "MEDIUM"
        ? "border-0 bg-amber-100 text-amber-700"
        : "";
  return <Badge variant="outline" className={className}>{priority}</Badge>;
}

function CategoryBadge({ category }: { category: TicketCategory }) {
  const className =
    category === "TECHNIQUE"
      ? "border-0 bg-sky-100 text-sky-700"
      : category === "FACTURATION"
        ? "border-0 bg-emerald-100 text-emerald-700"
        : category === "FORMATION"
          ? "border-0 bg-violet-100 text-violet-700"
          : category === "FEATURE"
            ? "border-0 bg-indigo-100 text-indigo-700"
            : category === "BUG"
              ? "border-0 bg-rose-100 text-rose-700"
              : "border-0 bg-slate-200 text-slate-700";
  return <Badge variant="outline" className={className}>{category}</Badge>;
}

export default function SupportPage() {
  const { user } = useAuthStore();
  const role = (user?.role || "READER") as Role;
  const isSuperAdmin = role === "SUPER_ADMIN";
  const canReply = role !== "READER";

  const [loading, setLoading] = useState(true);
  const [loadingContext, setLoadingContext] = useState(true);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [overview, setOverview] = useState<SupportOverview | null>(null);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [school, setSchool] = useState<SchoolData | null>(null);
  const [onboarding, setOnboarding] = useState<OnboardingPayload | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseArticle[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [replyMessage, setReplyMessage] = useState("");
  const [replyStatus, setReplyStatus] = useState<TicketStatus>("IN_PROGRESS");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [createFiles, setCreateFiles] = useState<File[]>([]);
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    schoolId: "",
    subject: "",
    description: "",
    priority: "MEDIUM" as TicketPriority,
    category: "TECHNIQUE" as TicketCategory,
  });

  const fetchContext = async () => {
    try {
      setLoadingContext(true);
      if (isSuperAdmin) {
        const res = await api.get("/schools?limit=500");
        const rows = Array.isArray(res.data?.schools) ? res.data.schools : [];
        setSchools(rows.map((item: any) => ({ id: item.id, name: item.name })));
        if (!createForm.schoolId && rows.length > 0) {
          setCreateForm((prev) => ({ ...prev, schoolId: rows[0].id }));
        }
      } else {
        const [schoolRes, onboardingRes] = await Promise.all([
          api.get("/schools/my-school"),
          api.get("/schools/my-school/onboarding"),
        ]);
        setSchool(schoolRes.data || null);
        setOnboarding(onboardingRes.data || null);
        const kbRes = await api.get("/support/my-school/knowledge-base?limit=4&featured=true");
        const kbItems = Array.isArray(kbRes.data?.items) ? kbRes.data.items : [];
        setKnowledgeBase(kbItems);
      }
    } catch {
      toast.error("Impossible de charger le contexte support.");
    } finally {
      setLoadingContext(false);
    }
  };

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const params: string[] = [];
      if (statusFilter !== "all") params.push(`status=${encodeURIComponent(statusFilter)}`);
      if (priorityFilter !== "all") params.push(`priority=${encodeURIComponent(priorityFilter)}`);
      if (categoryFilter !== "all") params.push(`category=${encodeURIComponent(categoryFilter)}`);
      if (search.trim()) params.push(`search=${encodeURIComponent(search.trim())}`);
      if (isSuperAdmin && schoolFilter !== "all") params.push(`schoolId=${encodeURIComponent(schoolFilter)}`);
      const query = params.length ? `?${params.join("&")}` : "";
      const endpoint = isSuperAdmin ? `/admin/support/tickets${query}` : `/support/my-school/tickets${query}`;
      const res = await api.get(endpoint);
      setTickets(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch {
      toast.error("Impossible de charger les tickets.");
    } finally {
      setLoading(false);
    }
  };

  const fetchOverview = async () => {
    if (!isSuperAdmin) return;
    try {
      const res = await api.get("/admin/support/overview");
      setOverview(res.data);
    } catch {
      toast.error("Impossible de charger l'aperçu support.");
    }
  };

  useEffect(() => {
    fetchContext();
  }, [isSuperAdmin]);

  useEffect(() => {
    fetchTickets();
    if (isSuperAdmin) {
      fetchOverview();
    }
  }, [isSuperAdmin, statusFilter, priorityFilter, categoryFilter, schoolFilter]);

  const summary = useMemo(() => ({
    total: tickets.length,
    open: tickets.filter((item) => item.status === "NEW" || item.status === "IN_PROGRESS").length,
    resolved: tickets.filter((item) => item.status === "RESOLVED").length,
    critical: tickets.filter((item) => item.priority === "CRITICAL").length,
  }), [tickets]);

  const visibleSteps = onboarding?.steps.filter((item) => !item.dismissed) || [];

  const formatBytes = (value: number) => {
    if (!value) return "0 o";
    if (value < 1024) return `${value} o`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} Ko`;
    return `${(value / (1024 * 1024)).toFixed(1)} Mo`;
  };

  const downloadAttachment = async (attachment: SupportAttachment) => {
    try {
      const endpoint = isSuperAdmin
        ? `/admin/support/attachments/${attachment.id}/download`
        : `/support/my-school/attachments/${attachment.id}/download`;
      const response = await api.get(endpoint, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", attachment.fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error("Telechargement impossible.");
    }
  };

  const createTicket = async () => {
    if (!createForm.subject.trim() || !createForm.description.trim()) {
      toast.error("Sujet et description obligatoires.");
      return;
    }

    try {
      const payload = new FormData();
      if (isSuperAdmin) {
        payload.append("schoolId", createForm.schoolId);
      }
      payload.append("subject", createForm.subject);
      payload.append("description", createForm.description);
      payload.append("priority", createForm.priority);
      payload.append("category", createForm.category);
      createFiles.forEach((file) => payload.append("files", file));
      await api.post(
        isSuperAdmin ? "/admin/support/tickets" : "/support/my-school/tickets",
        payload,
      );
      toast.success("Ticket cree.");
      setIsCreateOpen(false);
      setCreateForm((prev) => ({
        ...prev,
        subject: "",
        description: "",
        priority: "MEDIUM",
        category: "TECHNIQUE",
      }));
      setCreateFiles([]);
      fetchTickets();
      if (isSuperAdmin) {
        fetchOverview();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Creation impossible.");
    }
  };

  const updateStatus = async (ticket: SupportTicket, status: TicketStatus) => {
    try {
      await api.patch(`/admin/support/tickets/${ticket.id}`, { status });
      toast.success("Statut mis a jour.");
      fetchTickets();
      fetchOverview();
      if (selectedTicket?.id === ticket.id) setSelectedTicket({ ...selectedTicket, status });
    } catch {
      toast.error("Mise a jour impossible.");
    }
  };

  const sendReply = async () => {
    if (!selectedTicket || !replyMessage.trim()) {
      toast.error("Message vide.");
      return;
    }

    try {
      setSubmittingReply(true);
      const endpoint = isSuperAdmin
        ? `/admin/support/tickets/${selectedTicket.id}/reply`
        : `/support/my-school/tickets/${selectedTicket.id}/reply`;
      const payload = new FormData();
      payload.append("message", replyMessage.trim());
      payload.append("status", replyStatus);
      replyFiles.forEach((file) => payload.append("files", file));
      const res = await api.post(endpoint, payload);
      setSelectedTicket(res.data);
      setReplyMessage("");
      setReplyFiles([]);
      toast.success("Reponse envoyee.");
      fetchTickets();
      if (isSuperAdmin) {
        fetchOverview();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Envoi impossible.");
    } finally {
      setSubmittingReply(false);
    }
  };

  const dismissStep = async (stepId: string) => {
    if (!onboarding) return;
    try {
      const dismissed = Array.from(new Set([...(onboarding.state.dismissed || []), stepId]));
      const res = await api.patch("/schools/my-school/onboarding", { dismissed });
      setOnboarding(res.data);
    } catch {
      toast.error("Impossible de mettre a jour la checklist.");
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <LifeBuoy className="text-indigo-600" /> {isSuperAdmin ? "Support" : "Aide et support"}
          </h1>
          <p className="text-slate-500">
            {isSuperAdmin
              ? "Gestion centralisee des tickets support."
              : `Onboarding, aide rapide et support pour ${school?.name || "votre ecole"}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline" className="gap-2">
            <Link href="/dashboard/support/knowledge-base">
              <BookOpen size={16} />
              Base de connaissances
            </Link>
          </Button>
          {canReply ? (
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700"><Plus size={16} /> Nouveau ticket</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{isSuperAdmin ? "Creer un ticket" : "Ouvrir un ticket support"}</DialogTitle>
                  <DialogDescription>Decrivez le besoin ou le blocage de facon exploitable.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  {isSuperAdmin ? (
                    <div className="space-y-1">
                      <Label>Ecole</Label>
                      <select className="h-10 w-full rounded-md border px-2 text-sm" value={createForm.schoolId} onChange={(e) => setCreateForm((prev) => ({ ...prev, schoolId: e.target.value }))}>
                        {schools.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </div>
                  ) : null}
                  <div className="space-y-1">
                    <Label>Sujet</Label>
                    <Input value={createForm.subject} onChange={(e) => setCreateForm((prev) => ({ ...prev, subject: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Priorite</Label>
                    <select className="h-10 w-full rounded-md border px-2 text-sm" value={createForm.priority} onChange={(e) => setCreateForm((prev) => ({ ...prev, priority: e.target.value as TicketPriority }))}>
                      {priorityOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Categorie</Label>
                    <select className="h-10 w-full rounded-md border px-2 text-sm" value={createForm.category} onChange={(e) => setCreateForm((prev) => ({ ...prev, category: e.target.value as TicketCategory }))}>
                      {categoryOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Description</Label>
                    <Textarea value={createForm.description} onChange={(e) => setCreateForm((prev) => ({ ...prev, description: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Pieces jointes</Label>
                    <Input type="file" multiple onChange={(e) => setCreateFiles(Array.from(e.target.files || []))} />
                    {createFiles.length > 0 ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                        {createFiles.map((file) => (
                          <div key={`${file.name}-${file.size}`} className="flex items-center justify-between gap-2">
                            <span className="truncate">{file.name}</span>
                            <span>{formatBytes(file.size)}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Annuler</Button>
                  <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={createTicket}>Envoyer</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Tickets</p><p className="text-2xl font-black">{summary.total}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Ouverts</p><p className="text-2xl font-black text-blue-600">{summary.open}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Resolus</p><p className="text-2xl font-black text-emerald-600">{summary.resolved}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">{isSuperAdmin ? "Critiques" : "Onboarding"}</p><p className="text-2xl font-black">{isSuperAdmin ? summary.critical : `${onboarding?.progress.completed || 0}/${onboarding?.progress.total || 0}`}</p></CardContent></Card>
      </div>

      {isSuperAdmin && overview ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">En cours</p><p className="text-2xl font-black text-indigo-600">{overview.stats.inProgress}</p><p className="text-xs text-slate-500">{overview.stats.unassigned} non assignes</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">1ere reponse moyenne</p><p className="text-2xl font-black">{overview.stats.avgFirstResponseHours}h</p><p className="text-xs text-slate-500">Cible standard {overview.slaTargets.standardFirstResponseHours}h</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Resolution moyenne</p><p className="text-2xl font-black">{overview.stats.avgResolutionHours}h</p><p className="text-xs text-slate-500">Cible standard {overview.slaTargets.standardResolutionHours}h</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">SLA en depassement</p><p className="text-2xl font-black text-rose-600">{overview.stats.slaBreached}</p><p className="text-xs text-slate-500">{overview.stats.resolved30d} resolus sur 30 jours</p></CardContent></Card>
        </div>
      ) : null}

      {!isSuperAdmin ? (
        <div className="grid gap-6 xl:grid-cols-[1.3fr,1fr]">
          <Card>
            <CardHeader>
              <CardTitle>Checklist de demarrage</CardTitle>
              <CardDescription>Les etapes utiles pour mettre en service l'espace ecole.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingContext ? (
                <p className="py-8 text-center text-sm italic text-slate-400">Chargement...</p>
              ) : visibleSteps.length === 0 ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                  Toutes les etapes visibles sont completees.
                </div>
              ) : visibleSteps.map((step) => (
                <div key={step.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={step.completed ? "border-0 bg-emerald-100 text-emerald-700" : "border-0 bg-amber-100 text-amber-700"}>
                          {step.completed ? "Complete" : "A faire"}
                        </Badge>
                        <span className="font-semibold text-slate-900">{step.title}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-600">{step.description}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button asChild variant={step.completed ? "outline" : "default"} className={step.completed ? "" : "bg-indigo-600 hover:bg-indigo-700"}>
                        <Link href={step.href}>{step.completed ? "Ouvrir" : "Continuer"} <ExternalLink className="ml-2 h-4 w-4" /></Link>
                      </Button>
                      {!step.completed && canReply ? <Button variant="ghost" onClick={() => dismissStep(step.id)}>Masquer</Button> : null}
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Raccourcis utiles</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                {quickLinks.map((item) => (
                  <Link key={item.href} href={item.href} className="rounded-2xl border border-slate-200 p-4 transition-colors hover:border-indigo-200 hover:bg-indigo-50">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-slate-100 p-2"><item.icon className="h-4 w-4 text-slate-700" /></div>
                      <div><p className="font-semibold text-slate-900">{item.title}</p></div>
                    </div>
                  </Link>
                ))}
                {role === "SCHOOL_ADMIN" ? (
                  <Link href="/dashboard/school-settings" className="rounded-2xl border border-slate-200 p-4 transition-colors hover:border-indigo-200 hover:bg-indigo-50">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-slate-100 p-2"><Settings className="h-4 w-4 text-slate-700" /></div>
                      <div><p className="font-semibold text-slate-900">Parametres ecole</p></div>
                    </div>
                  </Link>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>FAQ rapide</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {faqItems.map((item) => (
                  <div key={item} className="rounded-2xl border border-slate-200 p-4 text-sm text-slate-600">
                    <div className="mb-2 flex items-center gap-2 text-slate-900"><BookOpen className="h-4 w-4 text-indigo-600" /> Reponse rapide</div>
                    {item}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Base de connaissances</CardTitle>
                <CardDescription>Procedures publiees pour gagner du temps sur les demandes recurrentes.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {knowledgeBase.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                    Aucun article mis en avant pour le moment.
                  </div>
                ) : knowledgeBase.map((article) => (
                  <Link
                    key={article.id}
                    href="/dashboard/support/knowledge-base"
                    className="block rounded-2xl border border-slate-200 p-4 transition-colors hover:border-indigo-200 hover:bg-indigo-50"
                  >
                    <div className="flex items-center gap-2 text-slate-900">
                      <BookOpen className="h-4 w-4 text-indigo-600" />
                      <span className="font-semibold">{article.title}</span>
                      {article.featured ? <Badge className="border-0 bg-indigo-100 text-indigo-700">Vedette</Badge> : null}
                    </div>
                    <div className="mt-2 text-xs uppercase tracking-wide text-slate-400">{article.category}</div>
                    <p className="mt-2 text-sm text-slate-600">{article.summary || "Consulter cet article dans la base de connaissances."}</p>
                  </Link>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Contexte ecole</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-600">
                <div className="flex items-center justify-between"><span>Ecole</span><strong className="text-slate-900">{school?.name || "-"}</strong></div>
                <div className="flex items-center justify-between"><span>Plan</span><strong className="text-slate-900">{school?.plan?.name || "-"}</strong></div>
                <div className="flex items-center justify-between"><span>Statut</span><strong className="text-slate-900">{school?.subscriptionStatus || "-"}</strong></div>
                <div className="flex items-center justify-between"><span>Email</span><strong className="text-slate-900">{school?.contactEmail || "-"}</strong></div>
                <div className="flex items-center justify-between"><span>Telephone</span><strong className="text-slate-900">{school?.phone || "-"}</strong></div>
                <div className="flex items-center justify-between"><span>Ville</span><strong className="text-slate-900">{school?.city || "-"}</strong></div>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Filtres</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && fetchTickets()} placeholder="Rechercher un ticket..." />
          </div>
          <select className="h-10 rounded-md border px-2 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">Tous statuts</option>
            {statusOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select className="h-10 rounded-md border px-2 text-sm" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="all">Toutes priorites</option>
            {priorityOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select className="h-10 rounded-md border px-2 text-sm" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">Toutes categories</option>
            {categoryOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          {isSuperAdmin ? (
            <select className="h-10 rounded-md border px-2 text-sm md:col-span-2" value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)}>
              <option value="all">Toutes ecoles</option>
              {schools.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          ) : null}
          <Button variant="outline" onClick={fetchTickets}>Appliquer</Button>
        </CardContent>
      </Card>

      {isSuperAdmin && overview?.categories?.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Categories dominantes</CardTitle>
            <CardDescription>Repartition des tickets crees sur les 30 derniers jours.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {overview.categories.map((item) => (
              <Badge key={item.category} variant="outline" className="px-3 py-1">
                {item.category}: {item.count}
              </Badge>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Tickets</CardTitle>
          <CardDescription>Suivi des demandes support.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ticket</TableHead>
                <TableHead>Ecole</TableHead>
                <TableHead>Categorie</TableHead>
                <TableHead>Priorite</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Mise a jour</TableHead>
                <TableHead>Messages</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} className="py-12 text-center italic text-slate-400">Chargement...</TableCell></TableRow>
              ) : tickets.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="py-12 text-center italic text-slate-400">Aucun ticket.</TableCell></TableRow>
              ) : tickets.map((ticket) => (
                <TableRow key={ticket.id}>
                  <TableCell><div className="flex flex-col"><span className="font-semibold">{ticket.subject}</span><span className="text-xs text-slate-500">{ticket.id.slice(0, 8)}</span></div></TableCell>
                  <TableCell className="text-sm">{ticket.schoolName}</TableCell>
                  <TableCell><CategoryBadge category={ticket.category} /></TableCell>
                  <TableCell><PriorityBadge priority={ticket.priority} /></TableCell>
                  <TableCell><StatusBadge status={ticket.status} /></TableCell>
                  <TableCell className="text-xs text-slate-500">{new Date(ticket.updatedAt).toLocaleString()}</TableCell>
                  <TableCell className="text-sm">{ticket.replies.length}</TableCell>
                  <TableCell className="text-right">
                    {isSuperAdmin ? (
                      <div className="space-x-2">
                        <select className="h-8 rounded border px-2 text-xs" value={ticket.status} onChange={(e) => updateStatus(ticket, e.target.value as TicketStatus)}>
                          {statusOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                        <Button variant="outline" size="sm" onClick={() => { setSelectedTicket(ticket); setReplyStatus(ticket.status === "NEW" ? "IN_PROGRESS" : ticket.status); }}>Ouvrir</Button>
                      </div>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => { setSelectedTicket(ticket); setReplyStatus(ticket.status === "NEW" ? "IN_PROGRESS" : ticket.status); }}>Ouvrir</Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!selectedTicket} onOpenChange={(open) => !open && setSelectedTicket(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{selectedTicket?.subject}</DialogTitle>
            <DialogDescription>{selectedTicket?.schoolName}</DialogDescription>
          </DialogHeader>
          {selectedTicket ? (
            <div className="space-y-4">
              <Card>
                <CardContent className="space-y-2 pt-4">
                  <div className="flex items-center gap-2">
                    <CategoryBadge category={selectedTicket.category} />
                    <PriorityBadge priority={selectedTicket.priority} />
                    <StatusBadge status={selectedTicket.status} />
                  </div>
                  <div className="grid gap-2 text-xs text-slate-500 md:grid-cols-2">
                    <div>Cree le {new Date(selectedTicket.createdAt).toLocaleString()}</div>
                    <div>Derniere mise a jour {new Date(selectedTicket.updatedAt).toLocaleString()}</div>
                    <div>
                      1ere reponse:{" "}
                      {selectedTicket.sla?.firstResponseHours != null
                        ? `${selectedTicket.sla.firstResponseHours}h`
                        : "en attente"}
                    </div>
                    <div>
                      Resolution:{" "}
                      {selectedTicket.sla?.resolutionHours != null
                        ? `${selectedTicket.sla.resolutionHours}h`
                        : `${selectedTicket.sla?.openDurationHours || 0}h ouvertes`}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedTicket.sla?.firstResponseBreached ? (
                      <Badge variant="destructive">SLA 1ere reponse depassee</Badge>
                    ) : null}
                    {selectedTicket.sla?.resolutionBreached ? (
                      <Badge variant="destructive">SLA resolution depassee</Badge>
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{selectedTicket.description}</p>
                  {selectedTicket.attachments.length > 0 ? (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Paperclip className="h-4 w-4" /> Pieces jointes
                      </div>
                      {selectedTicket.attachments.map((attachment) => (
                        <button
                          key={attachment.id}
                          type="button"
                          onClick={() => downloadAttachment(attachment)}
                          className="flex w-full items-center justify-between rounded-lg border bg-white px-3 py-2 text-left text-sm hover:border-indigo-200 hover:bg-indigo-50"
                        >
                          <span className="truncate">{attachment.fileName}</span>
                          <span className="ml-3 flex shrink-0 items-center gap-2 text-xs text-slate-500">
                            {formatBytes(attachment.sizeBytes)}
                            <Download className="h-4 w-4" />
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2 text-base"><MessageSquare size={16} /> Historique</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {selectedTicket.replies.length === 0 ? (
                    <p className="text-sm italic text-slate-400">Aucune reponse pour le moment.</p>
                  ) : selectedTicket.replies.map((reply) => (
                    <div key={reply.id} className="space-y-1 rounded-lg border bg-slate-50 p-3">
                      <div className="text-xs text-slate-500">{reply.authorEmail} ({reply.authorRole}) - {new Date(reply.createdAt).toLocaleString()}</div>
                      <p className="whitespace-pre-wrap text-sm text-slate-700">{reply.message}</p>
                      {reply.attachments.length > 0 ? (
                        <div className="mt-2 space-y-2">
                          {reply.attachments.map((attachment) => (
                            <button
                              key={attachment.id}
                              type="button"
                              onClick={() => downloadAttachment(attachment)}
                              className="flex w-full items-center justify-between rounded-lg border bg-white px-3 py-2 text-left text-sm hover:border-indigo-200 hover:bg-indigo-50"
                            >
                              <span className="truncate">{attachment.fileName}</span>
                              <span className="ml-3 flex shrink-0 items-center gap-2 text-xs text-slate-500">
                                {formatBytes(attachment.sizeBytes)}
                                <Download className="h-4 w-4" />
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </CardContent>
              </Card>
              {canReply ? (
                <Card>
                  <CardHeader><CardTitle className="text-base">Repondre</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    <select className="h-10 w-full rounded-md border px-2 text-sm md:w-60" value={replyStatus} onChange={(e) => setReplyStatus(e.target.value as TicketStatus)}>
                      {statusOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                    <Textarea value={replyMessage} onChange={(e) => setReplyMessage(e.target.value)} placeholder="Votre reponse..." />
                    <div className="space-y-2">
                      <Label>Pieces jointes</Label>
                      <Input type="file" multiple onChange={(e) => setReplyFiles(Array.from(e.target.files || []))} />
                      {replyFiles.length > 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                          {replyFiles.map((file) => (
                            <div key={`${file.name}-${file.size}`} className="flex items-center justify-between gap-2">
                              <span className="truncate">{file.name}</span>
                              <span>{formatBytes(file.size)}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </CardContent>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setSelectedTicket(null)}>Fermer</Button>
                    <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700" onClick={sendReply} disabled={submittingReply}><Send size={14} /> {submittingReply ? "Envoi..." : "Envoyer"}</Button>
                  </DialogFooter>
                </Card>
              ) : (
                <DialogFooter><Button variant="outline" onClick={() => setSelectedTicket(null)}>Fermer</Button></DialogFooter>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
