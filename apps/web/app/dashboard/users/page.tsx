"use client";

import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  Dialog,
  DialogContent,
  DialogDescription,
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
import { toast } from "sonner";
import { Loader2, Search, UserCheck, UserX, Users, ShieldCheck, Building2, Eye } from "lucide-react";

type GlobalUser = {
  id: string;
  email: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  role: "SUPER_ADMIN" | "SCHOOL_ADMIN" | "SECRETARY" | "READER";
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  school?: {
    id: string;
    name: string;
    city?: string | null;
    subscriptionStatus?: string;
  } | null;
  loginCount: number;
  supportTicketsCreated: number;
  supportTicketsAssigned: number;
};

type UserDetail = {
  id: string;
  email: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  role: string;
  isActive: boolean;
  invitedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  school?: {
    id: string;
    name: string;
    city?: string | null;
    subscriptionStatus?: string;
    subscriptionEnd?: string | null;
  } | null;
  loginLogs: Array<{
    id: string;
    ip?: string | null;
    userAgent?: string | null;
    success: boolean;
    createdAt: string;
    suspicious?: boolean;
    suspiciousFlags?: string[];
  }>;
  _count: {
    loginLogs: number;
    notifications: number;
    createdSupportTickets: number;
    assignedSupportTickets: number;
  };
};

const formatDate = (value?: string | null, withTime = false) => {
  if (!value) return "Jamais";
  const date = new Date(value);
  return withTime ? date.toLocaleString("fr-FR") : date.toLocaleDateString("fr-FR");
};

const roleLabel: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  SCHOOL_ADMIN: "Admin ecole",
  SECRETARY: "Secretaire",
  READER: "Lecture",
};

export default function GlobalUsersPage() {
  const [users, setUsers] = useState<GlobalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0, superAdmins: 0 });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0, limit: 20 });
  const [selectedUser, setSelectedUser] = useState<UserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [statusLoadingId, setStatusLoadingId] = useState<string | null>(null);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await api.get("/settings/users", {
        params: {
          search: search || undefined,
          role: role !== "all" ? role : undefined,
          status: status !== "all" ? status : undefined,
          page,
          limit: 20,
        },
      });
      setUsers(response.data.users || []);
      setStats(response.data.stats || { total: 0, active: 0, inactive: 0, superAdmins: 0 });
      setPagination(response.data.pagination || { page: 1, totalPages: 1, total: 0, limit: 20 });
    } catch (error) {
      toast.error("Impossible de charger les utilisateurs globaux");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, role, status, page]);

  const openDetails = async (userId: string) => {
    try {
      setDetailLoading(true);
      setDetailOpen(true);
      const response = await api.get(`/settings/users/${userId}`);
      setSelectedUser(response.data);
    } catch (error) {
      toast.error("Impossible de charger la fiche utilisateur");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleStatus = async (user: GlobalUser) => {
    try {
      setStatusLoadingId(user.id);
      await api.patch(`/settings/users/${user.id}/status`, {
        isActive: !user.isActive,
      });
      toast.success(user.isActive ? "Utilisateur desactive" : "Utilisateur reactive");
      await fetchUsers();
      if (selectedUser?.id === user.id) {
        await openDetails(user.id);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Impossible de modifier le statut utilisateur");
    } finally {
      setStatusLoadingId(null);
    }
  };

  const summaryCards = useMemo(
    () => [
      { label: "Total", value: stats.total, icon: Users },
      { label: "Actifs", value: stats.active, icon: UserCheck },
      { label: "Inactifs", value: stats.inactive, icon: UserX },
      { label: "Super Admins", value: stats.superAdmins, icon: ShieldCheck },
    ],
    [stats],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Utilisateurs globaux</h1>
        <p className="text-slate-500">Vue plateforme des comptes internes et des utilisateurs d ecoles.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {summaryCards.map((item) => (
          <Card key={item.label} className="border-slate-200">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-sm text-slate-500">{item.label}</p>
                <p className="text-2xl font-semibold text-slate-900">{item.value}</p>
              </div>
              <item.icon className="h-5 w-5 text-slate-400" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-slate-200">
        <CardHeader className="space-y-4">
          <CardTitle>Rechercher et filtrer</CardTitle>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Nom, email ou ecole"
                className="pl-9"
              />
            </div>
            <Select value={role} onValueChange={(value) => { setPage(1); setRole(value); }}>
              <SelectTrigger>
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les roles</SelectItem>
                <SelectItem value="SUPER_ADMIN">Super Admin</SelectItem>
                <SelectItem value="SCHOOL_ADMIN">Admin ecole</SelectItem>
                <SelectItem value="SECRETARY">Secretaire</SelectItem>
                <SelectItem value="READER">Lecture</SelectItem>
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(value) => { setPage(1); setStatus(value); }}>
              <SelectTrigger>
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="active">Actifs</SelectItem>
                <SelectItem value="inactive">Inactifs</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Utilisateur</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Ecole</TableHead>
                <TableHead>Activite</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-16 text-center text-slate-400">
                    <Loader2 className="mx-auto mb-3 h-5 w-5 animate-spin" />
                    Chargement des utilisateurs...
                  </TableCell>
                </TableRow>
              ) : users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-16 text-center text-slate-400">
                    Aucun utilisateur ne correspond aux filtres.
                  </TableCell>
                </TableRow>
              ) : (
                users.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="font-medium text-slate-900">{entry.name}</div>
                        <div className="text-xs text-slate-500">{entry.email}</div>
                        <Badge variant="outline" className={entry.isActive ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-600"}>
                          {entry.isActive ? "Actif" : "Inactif"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{roleLabel[entry.role] || entry.role}</Badge>
                    </TableCell>
                    <TableCell>
                      {entry.school ? (
                        <div className="space-y-1 text-sm">
                          <div className="font-medium text-slate-900">{entry.school.name}</div>
                          <div className="text-xs text-slate-500">{entry.school.city || "Ville non renseignee"}</div>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400">Plateforme</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1 text-xs text-slate-500">
                        <div>Dernier login: {formatDate(entry.lastLoginAt, true)}</div>
                        <div>{entry.loginCount} connexions</div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => void openDetails(entry.id)}>
                          <Eye className="mr-2 h-4 w-4" /> Voir
                        </Button>
                        <Button
                          size="sm"
                          variant={entry.isActive ? "destructive" : "default"}
                          onClick={() => void toggleStatus(entry)}
                          disabled={statusLoadingId === entry.id}
                        >
                          {statusLoadingId === entry.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          {entry.isActive ? "Desactiver" : "Reactiver"}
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

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>Page {pagination.page} / {pagination.totalPages} - {pagination.total} utilisateurs</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
            Precedent
          </Button>
          <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>
            Suivant
          </Button>
        </div>
      </div>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Fiche utilisateur</DialogTitle>
            <DialogDescription>Vue globale du compte, de son ecole et de ses connexions recentes.</DialogDescription>
          </DialogHeader>

          {detailLoading || !selectedUser ? (
            <div className="py-10 text-center text-slate-400">
              <Loader2 className="mx-auto mb-3 h-5 w-5 animate-spin" />
              Chargement de la fiche...
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Compte</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm text-slate-600">
                    <div className="font-semibold text-slate-900">{selectedUser.name}</div>
                    <div>{selectedUser.email}</div>
                    <div>Role: {roleLabel[selectedUser.role] || selectedUser.role}</div>
                    <div>Statut: {selectedUser.isActive ? "Actif" : "Inactif"}</div>
                    <div>Cree le {formatDate(selectedUser.createdAt, true)}</div>
                    <div>Dernier login: {formatDate(selectedUser.lastLoginAt, true)}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Ecole et volume</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm text-slate-600">
                    {selectedUser.school ? (
                      <>
                        <div className="flex items-center gap-2 font-semibold text-slate-900">
                          <Building2 className="h-4 w-4 text-slate-400" />
                          {selectedUser.school.name}
                        </div>
                        <div>{selectedUser.school.city || "Ville non renseignee"}</div>
                        <div>Abonnement: {selectedUser.school.subscriptionStatus || "N/A"}</div>
                        <div>Echeance: {formatDate(selectedUser.school.subscriptionEnd || null)}</div>
                      </>
                    ) : (
                      <div className="text-slate-500">Compte plateforme sans ecole rattachee.</div>
                    )}
                    <div>{selectedUser._count.loginLogs} connexions enregistrees</div>
                    <div>{selectedUser._count.notifications} notifications</div>
                    <div>{selectedUser._count.createdSupportTickets} tickets crees</div>
                    <div>{selectedUser._count.assignedSupportTickets} tickets assignes</div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Connexions recentes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-72 overflow-auto pr-2">
                    {selectedUser.loginLogs.length === 0 ? (
                      <div className="text-sm text-slate-400">Aucune connexion enregistree.</div>
                    ) : (
                      selectedUser.loginLogs.map((log) => (
                        <div key={log.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                          <div className="flex items-center justify-between">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline" className={log.success ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}>
                                {log.success ? "Succes" : "Echec"}
                              </Badge>
                              {log.suspicious ? (
                                <Badge variant="destructive">Suspect</Badge>
                              ) : null}
                            </div>
                            <span className="text-slate-500">{formatDate(log.createdAt, true)}</span>
                          </div>
                          <div className="mt-2 text-slate-600">IP: {log.ip || "Inconnue"}</div>
                          <div className="mt-1 text-xs text-slate-500 break-all">{log.userAgent || "User agent indisponible"}</div>
                          {log.suspiciousFlags?.length ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {log.suspiciousFlags.map((flag) => (
                                <Badge key={flag} variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
                                  {flag}
                                </Badge>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
