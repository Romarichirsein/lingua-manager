"use client";

import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Mail, Search, ShieldAlert, ShieldCheck, UserPlus, Users } from "lucide-react";

type PermissionDefinition = {
  key: string;
  label: string;
  description: string;
  section: string;
};

type SuperAdmin = {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  permissions: string[];
  notes?: string | null;
  updatedAt?: string | null;
};

const FULL_ACCESS = "superadmin.full_access";

const formatDate = (value?: string | null) => {
  if (!value) return "Jamais";
  return new Date(value).toLocaleString("fr-FR");
};

export default function SuperAdminsPage() {
  const { user, updateUser } = useAuthStore();
  const [admins, setAdmins] = useState<SuperAdmin[]>([]);
  const [catalog, setCatalog] = useState<PermissionDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    password: "",
    notes: "",
    permissions: [FULL_ACCESS],
  });
  const [isCreating, setIsCreating] = useState(false);

  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState<SuperAdmin | null>(null);
  const [permissionDraft, setPermissionDraft] = useState<string[]>([]);
  const [permissionNotes, setPermissionNotes] = useState("");
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [adminToDelete, setAdminToDelete] = useState<SuperAdmin | null>(null);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const groupedCatalog = useMemo(() => {
    return catalog.reduce<Record<string, PermissionDefinition[]>>((acc, permission) => {
      acc[permission.section] = [...(acc[permission.section] || []), permission];
      return acc;
    }, {});
  }, [catalog]);

  const fetchAdmins = async () => {
    try {
      setLoading(true);
      const [adminsResponse, catalogResponse] = await Promise.all([
        api.get("/settings/super-admins"),
        api.get("/settings/super-admin-permissions"),
      ]);
      setAdmins(adminsResponse.data || []);
      setCatalog(catalogResponse.data || []);
    } catch (error) {
      toast.error("Erreur lors du chargement des super admins");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAdmins();
  }, []);

  const togglePermission = (
    value: string[],
    permission: string,
    checked: boolean | string,
  ) => {
    const isChecked = checked === true;
    if (permission === FULL_ACCESS) {
      return isChecked ? [FULL_ACCESS] : [];
    }

    const next = isChecked
      ? Array.from(new Set([...value.filter((entry) => entry !== FULL_ACCESS), permission]))
      : value.filter((entry) => entry !== permission && entry !== FULL_ACCESS);

    return next;
  };

  const handleCreate = async () => {
    if (!createForm.email || !createForm.password || !createForm.name) {
      toast.error("Nom, email et mot de passe sont requis");
      return;
    }
    if (createForm.permissions.length === 0) {
      toast.error("Selectionnez au moins une permission");
      return;
    }

    setIsCreating(true);
    try {
      await api.post("/settings/super-admins", createForm);
      toast.success("Super admin cree");
      setIsCreateModalOpen(false);
      setCreateForm({ name: "", email: "", password: "", notes: "", permissions: [FULL_ACCESS] });
      await fetchAdmins();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de la creation du super admin");
    } finally {
      setIsCreating(false);
    }
  };

  const openPermissionsModal = (admin: SuperAdmin) => {
    setSelectedAdmin(admin);
    setPermissionDraft(admin.permissions || []);
    setPermissionNotes(admin.notes || "");
    setIsPermissionsModalOpen(true);
  };

  const handleSavePermissions = async () => {
    if (!selectedAdmin) return;
    if (permissionDraft.length === 0) {
      toast.error("Selectionnez au moins une permission");
      return;
    }

    setIsSavingPermissions(true);
    try {
      const response = await api.patch(`/settings/super-admins/${selectedAdmin.id}/permissions`, {
        permissions: permissionDraft,
        notes: permissionNotes,
      });
      toast.success("Permissions mises a jour");
      setAdmins((prev) => prev.map((entry) => (entry.id === selectedAdmin.id ? response.data : entry)));
      if (user?.id === selectedAdmin.id) {
        updateUser({ permissions: response.data.permissions || [] });
      }
      setIsPermissionsModalOpen(false);
      setSelectedAdmin(null);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Impossible de mettre a jour les permissions");
    } finally {
      setIsSavingPermissions(false);
    }
  };

  const handleDelete = async () => {
    if (!adminToDelete || !confirmPassword) return;
    setIsDeleting(true);
    try {
      await api.request({
        method: "DELETE",
        url: `/settings/super-admins/${adminToDelete.id}`,
        data: { adminPass: confirmPassword },
      });
      toast.success("Super admin supprime");
      setIsDeleteModalOpen(false);
      setConfirmPassword("");
      setAdminToDelete(null);
      await fetchAdmins();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de la suppression");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredAdmins = admins.filter((admin) => {
    const haystack = `${admin.name} ${admin.email}`.toLowerCase();
    return haystack.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Equipe super admin</h1>
          <p className="text-slate-500">Gestion des comptes plateforme et des permissions granulaires.</p>
        </div>
        <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2 bg-slate-900 text-white hover:bg-slate-800">
              <UserPlus className="h-4 w-4" /> Ajouter un super admin
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>Nouveau super admin</DialogTitle>
              <DialogDescription>Creer un compte interne et definir son niveau d acces.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="admin-name">Nom complet</Label>
                <Input id="admin-name" value={createForm.name} onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-email">Email</Label>
                <Input id="admin-email" type="email" value={createForm.email} onChange={(event) => setCreateForm((prev) => ({ ...prev, email: event.target.value }))} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="admin-password">Mot de passe temporaire</Label>
                <Input id="admin-password" type="password" value={createForm.password} onChange={(event) => setCreateForm((prev) => ({ ...prev, password: event.target.value }))} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="admin-notes">Notes internes</Label>
                <Input id="admin-notes" value={createForm.notes} onChange={(event) => setCreateForm((prev) => ({ ...prev, notes: event.target.value }))} />
              </div>
            </div>
            <div className="max-h-80 space-y-4 overflow-auto rounded-lg border border-slate-200 p-4">
              {Object.entries(groupedCatalog).map(([section, permissions]) => (
                <div key={section} className="space-y-3">
                  <div className="text-sm font-semibold text-slate-900">{section}</div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {permissions.map((permission) => (
                      <label key={permission.key} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
                        <Checkbox
                          checked={createForm.permissions.includes(permission.key)}
                          onCheckedChange={(checked) => setCreateForm((prev) => ({
                            ...prev,
                            permissions: togglePermission(prev.permissions, permission.key, checked),
                          }))}
                        />
                        <div>
                          <div className="text-sm font-medium text-slate-900">{permission.label}</div>
                          <div className="text-xs text-slate-500">{permission.description}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCreateModalOpen(false)}>Annuler</Button>
              <Button onClick={() => void handleCreate()} disabled={isCreating} className="bg-slate-900 text-white">
                {isCreating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Creer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="border-slate-200">
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-slate-500" /> Equipe interne</CardTitle>
            <CardDescription>{admins.length} compte(s) plateforme avec acces super admin.</CardDescription>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Rechercher un admin" className="pl-9" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Administrateur</TableHead>
                <TableHead>Permissions</TableHead>
                <TableHead>Activite</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-16 text-center text-slate-400">
                    <Loader2 className="mx-auto mb-3 h-5 w-5 animate-spin" />
                    Chargement...
                  </TableCell>
                </TableRow>
              ) : filteredAdmins.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-16 text-center text-slate-400">
                    Aucun super admin trouve.
                  </TableCell>
                </TableRow>
              ) : (
                filteredAdmins.map((admin) => (
                  <TableRow key={admin.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-900">{admin.name}</div>
                        <div className="flex items-center gap-1 text-xs text-slate-500">
                          <Mail className="h-3.5 w-3.5" /> {admin.email}
                        </div>
                        <Badge variant="outline" className={admin.isActive ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-600"}>
                          {admin.isActive ? "Actif" : "Inactif"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        {admin.permissions.includes(FULL_ACCESS) ? (
                          <Badge className="bg-indigo-600 text-white hover:bg-indigo-600">Acces complet</Badge>
                        ) : (
                          admin.permissions.slice(0, 3).map((permission) => (
                            <Badge key={permission} variant="outline">{permission}</Badge>
                          ))
                        )}
                        {!admin.permissions.includes(FULL_ACCESS) && admin.permissions.length > 3 ? (
                          <Badge variant="outline">+{admin.permissions.length - 3}</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1 text-xs text-slate-500">
                        <div>Creation: {formatDate(admin.createdAt)}</div>
                        <div>Dernier login: {formatDate(admin.lastLoginAt)}</div>
                        {admin.updatedAt ? <div>Droits maj: {formatDate(admin.updatedAt)}</div> : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => openPermissionsModal(admin)}>
                          <ShieldCheck className="mr-2 h-4 w-4" /> Droits
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={() => {
                            setAdminToDelete(admin);
                            setIsDeleteModalOpen(true);
                          }}
                        >
                          Supprimer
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

      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="flex items-start gap-3 p-4 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 text-amber-600" />
          <div>
            Toute creation, suppression ou modification de permissions super admin est ecrite dans l audit. Tant qu un compte n a pas de droits explicites, il conserve un acces complet par compatibilite avec l existant.
          </div>
        </CardContent>
      </Card>

      <Dialog open={isPermissionsModalOpen} onOpenChange={setIsPermissionsModalOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Permissions super admin</DialogTitle>
            <DialogDescription>{selectedAdmin?.name} - {selectedAdmin?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="permission-notes">Notes internes</Label>
              <Input id="permission-notes" value={permissionNotes} onChange={(event) => setPermissionNotes(event.target.value)} />
            </div>
            <div className="max-h-80 space-y-4 overflow-auto rounded-lg border border-slate-200 p-4">
              {Object.entries(groupedCatalog).map(([section, permissions]) => (
                <div key={section} className="space-y-3">
                  <div className="text-sm font-semibold text-slate-900">{section}</div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {permissions.map((permission) => (
                      <label key={permission.key} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
                        <Checkbox
                          checked={permissionDraft.includes(permission.key)}
                          onCheckedChange={(checked) => setPermissionDraft((prev) => togglePermission(prev, permission.key, checked))}
                        />
                        <div>
                          <div className="text-sm font-medium text-slate-900">{permission.label}</div>
                          <div className="text-xs text-slate-500">{permission.description}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPermissionsModalOpen(false)}>Annuler</Button>
            <Button onClick={() => void handleSavePermissions()} disabled={isSavingPermissions} className="bg-slate-900 text-white">
              {isSavingPermissions ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent className="sm:max-w-[420px] border-red-100 bg-red-50/10">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <ShieldAlert className="h-5 w-5" /> Suppression definitive
            </DialogTitle>
            <DialogDescription>
              Vous allez supprimer l acces de <strong>{adminToDelete?.name}</strong>. Confirmez avec votre mot de passe.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Mot de passe administrateur</Label>
            <Input id="confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteModalOpen(false)}>Annuler</Button>
            <Button variant="destructive" onClick={() => void handleDelete()} disabled={isDeleting || !confirmPassword}>
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
