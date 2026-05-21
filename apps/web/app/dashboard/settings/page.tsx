"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import api from "@/lib/api";
import {
    Settings,
    Mail,
    Shield,
    Globe,
    Save,
    Loader2,
    Key,
    Bell,
    Database,
    CreditCard,
    HardDrive,
    Server,
    Palette,
    MessageSquare,
    Check,
    ShieldCheck
} from "lucide-react";

interface Setting {
    key: string;
    value: string;
    description: string;
}

interface MaintenanceSettings {
    enabled: boolean;
    isActive: boolean;
    isScheduled: boolean;
    status: "inactive" | "scheduled" | "active";
    message: string;
    startsAt: string | null;
    estimatedDurationHours: number | null;
    allowSuperAdmins: boolean;
    allowedAdminEmails: string[];
    updatedAt: string | null;
}

export default function SettingsPage() {
    const [settings, setSettings] = useState<Setting[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isTestingEmail, setIsTestingEmail] = useState(false);
    const [isBackingUp, setIsBackingUp] = useState(false);
    const [isSavingMaintenance, setIsSavingMaintenance] = useState(false);
    const [formData, setFormData] = useState<Record<string, string>>({});
    const [emailTemplates, setEmailTemplates] = useState<any[]>([]);
    const [whatsappTemplates, setWhatsappTemplates] = useState<any[]>([]);
    const [maintenance, setMaintenance] = useState<MaintenanceSettings | null>(null);
    const [maintenanceForm, setMaintenanceForm] = useState({
        enabled: false,
        message: "Maintenance planifiee en cours. Nous revenons tres bientot.",
        estimatedDurationHours: "2",
        scheduleEnabled: false,
        startsAt: "",
        allowSuperAdmins: true,
        allowedAdminEmailsText: "",
        notifySchools: true,
    });

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const response = await api.get("/settings");
            const data = response.data;
            setSettings(data);

            const initialFormData: Record<string, string> = {};
            data.forEach((s: Setting) => {
                initialFormData[s.key] = s.value;
            });
            setFormData(initialFormData);

            // Fetch templates
            const [emailRes, waRes, maintenanceRes] = await Promise.all([
                api.get("/templates/email").catch(() => ({ data: [] })),
                api.get("/templates/whatsapp").catch(() => ({ data: [] })),
                api.get("/settings/maintenance").catch(() => ({ data: null })),
            ]);
            setEmailTemplates(emailRes.data);
            setWhatsappTemplates(waRes.data);
            syncMaintenanceForm(maintenanceRes.data || null);
        } catch (error) {
            toast.error("Erreur lors du chargement des paramètres");
        } finally {
            setIsLoading(false);
        }
    };

    const handleInputChange = (key: string, value: string) => {
        setFormData(prev => ({ ...prev, [key]: value }));
    };

    const handleMaintenanceChange = (key: keyof typeof maintenanceForm, value: string | boolean) => {
        setMaintenanceForm(prev => ({ ...prev, [key]: value }));
    };

    const formatDateTimeInput = (value?: string | null) => {
        if (!value) return "";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "";
        const pad = (part: number) => String(part).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    };

    const syncMaintenanceForm = (data: MaintenanceSettings | null) => {
        if (!data) return;
        setMaintenance(data);
        setMaintenanceForm({
            enabled: data.enabled,
            message: data.message || "Maintenance planifiee en cours. Nous revenons tres bientot.",
            estimatedDurationHours: data.estimatedDurationHours ? String(data.estimatedDurationHours) : "",
            scheduleEnabled: !!data.startsAt && data.isScheduled,
            startsAt: formatDateTimeInput(data.startsAt),
            allowSuperAdmins: data.allowSuperAdmins !== false,
            allowedAdminEmailsText: (data.allowedAdminEmails || []).join("\n"),
            notifySchools: true,
        });
    };

    const handleSave = async (keys: string[]) => {
        setIsSaving(true);
        try {
            const updates = keys.map(key => ({
                key,
                value: formData[key]
            }));

            await api.post("/settings/bulk", updates);

            toast.success("Paramètres mis à jour avec succès");
            fetchSettings();
        } catch (error) {
            toast.error("Erreur lors de la mise à jour des paramètres");
        } finally {
            setIsSaving(false);
        }
    };

    const handleTestEmail = async () => {
        setIsTestingEmail(true);
        try {
            await api.post("/settings/test-email", {
                host: formData["smtp_host"],
                port: formData["smtp_port"],
                user: formData["smtp_user"],
                pass: formData["smtp_pass"],
            });
            toast.success("Email de test envoyé avec succès");
        } catch (error) {
            toast.error("Échec de l'envoi de l'email de test. Vérifiez vos paramètres.");
        } finally {
            setIsTestingEmail(false);
        }
    };

    const handleTriggerBackup = async () => {
        setIsBackingUp(true);
        try {
            await api.post("/settings/trigger-backup");
            toast.success("Sauvegarde déclenchée avec succès");
        } catch (error) {
            toast.error("Erreur lors du déclenchement de la sauvegarde");
        } finally {
            setIsBackingUp(false);
        }
    };

    const handleSaveMaintenance = async () => {
        setIsSavingMaintenance(true);
        try {
            const payload = {
                enabled: maintenanceForm.enabled,
                message: maintenanceForm.message,
                estimatedDurationHours: maintenanceForm.estimatedDurationHours
                    ? Number(maintenanceForm.estimatedDurationHours)
                    : null,
                startsAt: maintenanceForm.scheduleEnabled && maintenanceForm.startsAt
                    ? new Date(maintenanceForm.startsAt).toISOString()
                    : null,
                allowSuperAdmins: maintenanceForm.allowSuperAdmins,
                allowedAdminEmails: maintenanceForm.allowedAdminEmailsText
                    .split(/[\n,;]/g)
                    .map((email) => email.trim().toLowerCase())
                    .filter(Boolean),
                notifySchools: maintenanceForm.notifySchools,
            };

            const response = await api.patch("/settings/maintenance", payload);
            syncMaintenanceForm(response.data);
            toast.success(payload.enabled ? "Mode maintenance mis a jour." : "Mode maintenance desactive.");
        } catch (error) {
            toast.error("Impossible de mettre a jour le mode maintenance.");
        } finally {
            setIsSavingMaintenance(false);
        }
    };

    const toggleEmailTemplate = async (id: string, current: boolean) => {
        try {
            await api.patch(`/templates/email/${id}/toggle`, { isActive: !current });
            toast.success("Statut du template mis à jour");
            setEmailTemplates(prev => prev.map(t => t.id === id ? { ...t, isActive: !current } : t));
        } catch (e) {
            toast.error("Erreur de mise à jour du template");
        }
    };

    const toggleWhatsAppTemplate = async (id: string, current: boolean) => {
        try {
            await api.patch(`/templates/whatsapp/${id}/toggle`, { isActive: !current });
            toast.success("Statut du modèle mis à jour");
            setWhatsappTemplates(prev => prev.map(t => t.id === id ? { ...t, isActive: !current } : t));
        } catch (e) {
            toast.error("Erreur de mise à jour du modèle");
        }
    };

    if (isLoading) {
        return (
            <div className="flex h-[400px] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="flex-1 space-y-4 p-8 pt-6">
            <div className="flex items-center justify-between">
                <h2 className="text-3xl font-bold tracking-tight">Paramètres de la plateforme</h2>
            </div>

            <Tabs defaultValue="general" className="space-y-4">
                <TabsList className="flex flex-wrap h-auto gap-2">
                    <TabsTrigger value="general" className="flex items-center gap-2">
                        <Globe className="h-4 w-4" /> Général
                    </TabsTrigger>
                    <TabsTrigger value="payments" className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4" /> Paiements (OM/MTN)
                    </TabsTrigger>
                    <TabsTrigger value="email" className="flex items-center gap-2">
                        <Mail className="h-4 w-4" /> Email (SMTP)
                    </TabsTrigger>
                    <TabsTrigger value="backups" className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4" /> Sauvegardes
                    </TabsTrigger>
                    <TabsTrigger value="security" className="flex items-center gap-2">
                        <Shield className="h-4 w-4" /> Sécurité
                    </TabsTrigger>
                    <TabsTrigger value="branding" className="flex items-center gap-2">
                        <Palette className="h-4 w-4" /> Branding
                    </TabsTrigger>
                    <TabsTrigger value="whatsapp" className="flex items-center gap-2">
                        <MessageSquare className="h-4 w-4" /> WhatsApp
                    </TabsTrigger>
                    <TabsTrigger value="advanced" className="flex items-center gap-2">
                        <Server className="h-4 w-4" /> Avancé
                    </TabsTrigger>
                </TabsList>

                {/* General Settings */}
                <TabsContent value="general" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Informations Générales</CardTitle>
                            <CardDescription>
                                Configurez les informations de base de votre instance LinguaManager.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-2">
                                <Label htmlFor="platform_name">Nom de la plateforme</Label>
                                <Input
                                    id="platform_name"
                                    value={formData["platform_name"] || ""}
                                    onChange={(e) => handleInputChange("platform_name", e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="support_email">Email de support</Label>
                                <Input
                                    id="support_email"
                                    value={formData["support_email"] || ""}
                                    onChange={(e) => handleInputChange("support_email", e.target.value)}
                                />
                            </div>
                        </CardContent>
                        <CardFooter>
                            <Button onClick={() => handleSave(["platform_name", "support_email"])} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Enregistrer les modifications
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>

                {/* Email Settings */}
                <TabsContent value="email" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Configuration SMTP</CardTitle>
                            <CardDescription>
                                Paramètres pour l'envoi d'emails transactionnels.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="smtp_host">Serveur SMTP</Label>
                                    <Input
                                        id="smtp_host"
                                        placeholder="smtp.example.com"
                                        value={formData["smtp_host"] || ""}
                                        onChange={(e) => handleInputChange("smtp_host", e.target.value)}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="smtp_port">Port</Label>
                                    <Input
                                        id="smtp_port"
                                        placeholder="587"
                                        value={formData["smtp_port"] || ""}
                                        onChange={(e) => handleInputChange("smtp_port", e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="smtp_user">Utilisateur</Label>
                                <Input
                                    id="smtp_user"
                                    value={formData["smtp_user"] || ""}
                                    onChange={(e) => handleInputChange("smtp_user", e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="smtp_pass">Mot de passe</Label>
                                <Input
                                    id="smtp_pass"
                                    type="password"
                                    value={formData["smtp_pass"] || ""}
                                    onChange={(e) => handleInputChange("smtp_pass", e.target.value)}
                                />
                            </div>
                        </CardContent>
                        <CardFooter className="flex justify-between">
                            <Button variant="outline" onClick={handleTestEmail} disabled={isTestingEmail}>
                                {isTestingEmail && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Tester la connexion
                            </Button>
                            <Button onClick={() => handleSave(["smtp_host", "smtp_port", "smtp_user", "smtp_pass"])} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Enregistrer
                            </Button>
                        </CardFooter>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Templates Email</CardTitle>
                            <CardDescription>Gérez les modèles d'emails transactionnels de la plateforme.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nom</TableHead>
                                        <TableHead>Sujet</TableHead>
                                        <TableHead>Variables</TableHead>
                                        <TableHead>Statut</TableHead>
                                        <TableHead className="text-right">Activation</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {emailTemplates.length === 0 ? (
                                        <TableRow><TableCell colSpan={5} className="text-center italic text-slate-500 py-4">Aucun template email configuré.</TableCell></TableRow>
                                    ) : (
                                        emailTemplates.map(t => (
                                            <TableRow key={t.id}>
                                                <TableCell className="font-medium text-slate-800">{t.name}</TableCell>
                                                <TableCell className="text-xs text-slate-500 truncate max-w-[200px]">{t.subject}</TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="text-[10px] bg-slate-50">{t.variables ? JSON.parse(t.variables).length : 0} var(s)</Badge>
                                                </TableCell>
                                                <TableCell>
                                                    {t.isActive ? <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200">Actif</Badge> : <Badge variant="secondary">Inactif</Badge>}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Switch checked={t.isActive} onCheckedChange={() => toggleEmailTemplate(t.id, t.isActive)} />
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Payments Settings */}
                <TabsContent value="payments" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Intégrations de Paiement</CardTitle>
                            <CardDescription>
                                Configurez les clés API pour Orange Money et MTN Mobile Money. (Laissez vide si non disponibles)
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <h3 className="text-sm font-semibold text-orange-500">Orange Money</h3>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="om_client_id">Client ID</Label>
                                    <Input
                                        id="om_client_id"
                                        placeholder="Votre OM Client ID"
                                        value={formData["om_client_id"] || ""}
                                        onChange={(e) => handleInputChange("om_client_id", e.target.value)}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="om_client_secret">Client Secret</Label>
                                    <Input
                                        id="om_client_secret"
                                        type="password"
                                        placeholder="Votre OM Client Secret"
                                        value={formData["om_client_secret"] || ""}
                                        onChange={(e) => handleInputChange("om_client_secret", e.target.value)}
                                    />
                                </div>
                            </div>

                            <h3 className="text-sm font-semibold text-yellow-600 mt-4">MTN Mobile Money</h3>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="mtn_api_user">API User</Label>
                                    <Input
                                        id="mtn_api_user"
                                        placeholder="Votre MTN API User"
                                        value={formData["mtn_api_user"] || ""}
                                        onChange={(e) => handleInputChange("mtn_api_user", e.target.value)}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="mtn_api_key">API Key</Label>
                                    <Input
                                        id="mtn_api_key"
                                        type="password"
                                        placeholder="Votre MTN API Key"
                                        value={formData["mtn_api_key"] || ""}
                                        onChange={(e) => handleInputChange("mtn_api_key", e.target.value)}
                                    />
                                </div>
                            </div>
                        </CardContent>
                        <CardFooter>
                            <Button onClick={() => handleSave(["om_client_id", "om_client_secret", "mtn_api_user", "mtn_api_key"])} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Enregistrer les clés
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>

                {/* Backups Settings */}
                <TabsContent value="backups" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Sauvegardes Système</CardTitle>
                            <CardDescription>
                                Configurez les politiques de sauvegarde automatique de la base de données.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="backup_frequency">Fréquence (cron)</Label>
                                    <Input
                                        id="backup_frequency"
                                        placeholder="0 0 * * *"
                                        value={formData["backup_frequency"] || "0 0 * * *"}
                                        onChange={(e) => handleInputChange("backup_frequency", e.target.value)}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="backup_retention">Rétention (jours)</Label>
                                    <Input
                                        id="backup_retention"
                                        type="number"
                                        value={formData["backup_retention"] || "30"}
                                        onChange={(e) => handleInputChange("backup_retention", e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="s3_bucket">Bucket S3 de destination</Label>
                                <Input
                                    id="s3_bucket"
                                    placeholder="s3://lingua-manager-backups"
                                    value={formData["s3_bucket"] || ""}
                                    onChange={(e) => handleInputChange("s3_bucket", e.target.value)}
                                />
                            </div>
                        </CardContent>
                        <CardFooter className="flex justify-between">
                            <Button variant="outline" onClick={handleTriggerBackup} disabled={isBackingUp}>
                                {isBackingUp && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Déclencher une sauvegarde
                            </Button>
                            <Button onClick={() => handleSave(["backup_frequency", "backup_retention", "s3_bucket"])} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Enregistrer
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>

                {/* Security Settings */}
                <TabsContent value="security" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Sécurité & Authentification</CardTitle>
                            <CardDescription>
                                Gérez les politiques de sécurité globales.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center justify-between space-x-2">
                                <div className="flex flex-col space-y-1">
                                    <Label>Double authentification (2FA) forcée</Label>
                                    <span className="text-sm text-muted-foreground">Demander le 2FA pour tous les administrateurs.</span>
                                </div>
                                <Switch
                                    checked={(formData["security_2fa_enforced"] || "false") === "true"}
                                    onCheckedChange={(checked) => handleInputChange("security_2fa_enforced", checked ? "true" : "false")}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="max_login_attempts">Tentatives de connexion max</Label>
                                <Input
                                    id="max_login_attempts"
                                    value={formData["max_login_attempts"] || "5"}
                                    onChange={(e) => handleInputChange("max_login_attempts", e.target.value)}
                                />
                            </div>
                        </CardContent>
                        <CardFooter>
                            <Button onClick={() => handleSave(["security_2fa_enforced", "max_login_attempts"])} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Enregistrer
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>

                {/* Branding Settings */}
                <TabsContent value="branding" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Identité Visuelle (Branding)</CardTitle>
                            <CardDescription>
                                Personnalisez l'apparence de la plateforme pour vos clients.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-2">
                                <Label htmlFor="brand_name">Nom de la marque</Label>
                                <Input
                                    id="brand_name"
                                    value={formData["brand_name"] || ""}
                                    onChange={(e) => handleInputChange("brand_name", e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="brand_logo">URL du Logo (Horizontal)</Label>
                                <Input
                                    id="brand_logo"
                                    value={formData["brand_logo"] || ""}
                                    onChange={(e) => handleInputChange("brand_logo", e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="brand_favicon">URL du Favicon</Label>
                                <Input
                                    id="brand_favicon"
                                    value={formData["brand_favicon"] || ""}
                                    onChange={(e) => handleInputChange("brand_favicon", e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="brand_primary_color">Couleur Primaire (Hex)</Label>
                                <div className="flex gap-2">
                                    <Input
                                        id="brand_primary_color"
                                        value={formData["brand_primary_color"] || "#1e40af"}
                                        onChange={(e) => handleInputChange("brand_primary_color", e.target.value)}
                                        className="font-mono"
                                    />
                                    <div
                                        className="w-10 h-10 rounded border"
                                        style={{ backgroundColor: formData["brand_primary_color"] || "#1e40af" }}
                                    />
                                </div>
                            </div>
                        </CardContent>
                        <CardFooter className="flex flex-col items-stretch gap-4">
                            <div className="p-4 bg-slate-50 border border-dashed rounded-lg space-y-3">
                                <Label className="text-xs font-bold text-slate-400 uppercase">Aperçu du Branding (Temps réel)</Label>
                                <div className="flex items-center gap-4 p-3 bg-white border rounded shadow-sm">
                                    <div className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden bg-slate-100">
                                        {formData["brand_logo"] ? (
                                            <img src={formData["brand_logo"]} alt="Logo" className="w-6 h-6 object-contain" />
                                        ) : (
                                            <ShieldCheck size={16} />
                                        )}
                                    </div>
                                    <div className="flex-1 space-y-1">
                                        <div className="h-2 w-24 bg-slate-100 rounded" />
                                        <div className="h-1.5 w-16 bg-slate-50 rounded" />
                                    </div>
                                    <Button size="sm" style={{ backgroundColor: formData["brand_primary_color"] || "#1e40af" }} className="h-7 text-[10px] text-white pointer-events-none">
                                        Bouton Action
                                    </Button>
                                </div>
                                <p className="text-[10px] text-slate-400">Cet aperçu montre comment votre logo et votre couleur primaire s'intégreront dans l'interface.</p>
                            </div>
                            <Button onClick={() => handleSave(["brand_name", "brand_logo", "brand_favicon", "brand_primary_color"])} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Enregistrer l'identité
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>

                {/* WhatsApp Settings */}
                <TabsContent value="whatsapp" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Configuration WhatsApp (Cloud API)</CardTitle>
                            <CardDescription>
                                Paramètres pour l'envoi de notifications automatisées via WhatsApp.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-2">
                                <Label htmlFor="whatsapp_instance_id">ID de l'instance (Phone Number ID)</Label>
                                <Input
                                    id="whatsapp_instance_id"
                                    placeholder="Ex: 10594823223..."
                                    value={formData["whatsapp_instance_id"] || ""}
                                    onChange={(e) => handleInputChange("whatsapp_instance_id", e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="whatsapp_api_key">Token d'accès API (Permanent Token)</Label>
                                <Input
                                    id="whatsapp_api_key"
                                    type="password"
                                    placeholder="EAAG...."
                                    value={formData["whatsapp_api_key"] || ""}
                                    onChange={(e) => handleInputChange("whatsapp_api_key", e.target.value)}
                                />
                            </div>
                        </CardContent>
                        <CardFooter>
                            <Button onClick={() => handleSave(["whatsapp_instance_id", "whatsapp_api_key"])} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Sauvegarder la configuration WhatsApp
                            </Button>
                        </CardFooter>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Modèles WhatsApp (Cloud API)</CardTitle>
                            <CardDescription>Gérez les modèles de messages approuvés par Meta.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nom (ID)</TableHead>
                                        <TableHead>Catégorie / Langue</TableHead>
                                        <TableHead>Statut Meta</TableHead>
                                        <TableHead>Activation</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {whatsappTemplates.length === 0 ? (
                                        <TableRow><TableCell colSpan={4} className="text-center italic text-slate-500 py-4">Aucun modèle WhatsApp synchronisé.</TableCell></TableRow>
                                    ) : (
                                        whatsappTemplates.map(t => (
                                            <TableRow key={t.id}>
                                                <TableCell className="font-medium text-slate-800">
                                                    {t.name}<br />
                                                    <span className="text-[10px] text-slate-400 font-mono">{t.metaTemplateId || "Non synchronisé"}</span>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex gap-1">
                                                        <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                                                        <Badge variant="outline" className="text-[10px]">{t.language}</Badge>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    {t.status === "APPROVED" ? (
                                                        <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200">Approuvé</Badge>
                                                    ) : t.status === "REJECTED" ? (
                                                        <Badge variant="destructive">Rejeté</Badge>
                                                    ) : (
                                                        <Badge variant="secondary">En attente</Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Switch
                                                        checked={t.isActive}
                                                        onCheckedChange={() => toggleWhatsAppTemplate(t.id, t.isActive)}
                                                        disabled={t.status !== "APPROVED"}
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Advanced Settings */}
                <TabsContent value="advanced" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Paramètres Avancés</CardTitle>
                            <CardDescription>
                                Configuration du système et maintenance.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-2">
                                <Label htmlFor="trial_days">Durée période d'essai (jours)</Label>
                                <Input
                                    id="trial_days"
                                    type="number"
                                    value={formData["trial_days"] || "30"}
                                    onChange={(e) => handleInputChange("trial_days", e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2 mt-4">
                                <Label htmlFor="sentry_dsn">Sentry DSN (Suivi des erreurs)</Label>
                                <Input
                                    id="sentry_dsn"
                                    placeholder="https://example@sentry.io/123"
                                    value={formData["sentry_dsn"] || ""}
                                    onChange={(e) => handleInputChange("sentry_dsn", e.target.value)}
                                />
                            </div>
                        </CardContent>
                        <CardFooter>
                            <div className="flex flex-wrap items-center gap-3">
                                <Button onClick={() => handleSave(["trial_days", "sentry_dsn"])} disabled={isSaving}>
                                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Enregistrer
                                </Button>
                                <Button asChild variant="outline">
                                    <Link href="/dashboard/settings/environment">Variables d'environnement</Link>
                                </Button>
                            </div>
                        </CardFooter>
                    </Card>

                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <CardTitle>Mode maintenance</CardTitle>
                                    <CardDescription>
                                        Activez une maintenance immediate ou planifiee et bloquez proprement les acces ecole.
                                    </CardDescription>
                                </div>
                                <Badge
                                    variant="outline"
                                    className={
                                        maintenance?.status === "active"
                                            ? "border-amber-300 bg-amber-50 text-amber-700"
                                            : maintenance?.status === "scheduled"
                                                ? "border-sky-300 bg-sky-50 text-sky-700"
                                                : "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    }
                                >
                                    {maintenance?.status === "active"
                                        ? "Active"
                                        : maintenance?.status === "scheduled"
                                            ? "Planifiee"
                                            : "Inactive"}
                                </Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                                <div className="font-medium text-slate-900">
                                    {maintenance?.updatedAt
                                        ? `Derniere mise a jour: ${new Date(maintenance.updatedAt).toLocaleString("fr-FR")}`
                                        : "Aucune maintenance configuree pour le moment."}
                                </div>
                                <div className="mt-1">
                                    Les super admins peuvent rester autorises, et une liste d admins d ecole peut etre laissee active pour les tests ou validations.
                                </div>
                            </div>

                            <div className="flex items-center justify-between rounded-xl border p-4">
                                <div className="space-y-1">
                                    <Label>Activer le mode maintenance</Label>
                                    <div className="text-sm text-muted-foreground">
                                        Si active sans date programmee, le blocage prend effet immediatement.
                                    </div>
                                </div>
                                <Switch
                                    checked={maintenanceForm.enabled}
                                    onCheckedChange={(checked) => handleMaintenanceChange("enabled", checked)}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="maintenance_message">Message affiche aux utilisateurs</Label>
                                <Textarea
                                    id="maintenance_message"
                                    rows={4}
                                    value={maintenanceForm.message}
                                    onChange={(e) => handleMaintenanceChange("message", e.target.value)}
                                />
                            </div>

                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label htmlFor="maintenance_eta">Duree estimee (heures)</Label>
                                    <Input
                                        id="maintenance_eta"
                                        type="number"
                                        min="1"
                                        max="72"
                                        value={maintenanceForm.estimatedDurationHours}
                                        onChange={(e) => handleMaintenanceChange("estimatedDurationHours", e.target.value)}
                                    />
                                </div>
                                <div className="flex items-center justify-between rounded-xl border p-4">
                                    <div className="space-y-1">
                                        <Label>Programmer pour plus tard</Label>
                                        <div className="text-sm text-muted-foreground">
                                            Desactivez pour une activation immediate.
                                        </div>
                                    </div>
                                    <Switch
                                        checked={maintenanceForm.scheduleEnabled}
                                        onCheckedChange={(checked) => handleMaintenanceChange("scheduleEnabled", checked)}
                                    />
                                </div>
                            </div>

                            {maintenanceForm.scheduleEnabled && (
                                <div className="grid gap-2">
                                    <Label htmlFor="maintenance_starts_at">Date et heure de debut</Label>
                                    <Input
                                        id="maintenance_starts_at"
                                        type="datetime-local"
                                        value={maintenanceForm.startsAt}
                                        onChange={(e) => handleMaintenanceChange("startsAt", e.target.value)}
                                    />
                                </div>
                            )}

                            <div className="flex items-center justify-between rounded-xl border p-4">
                                <div className="space-y-1">
                                    <Label>Autoriser les super admins</Label>
                                    <div className="text-sm text-muted-foreground">
                                        Recommande pour superviser la plateforme pendant l intervention.
                                    </div>
                                </div>
                                <Switch
                                    checked={maintenanceForm.allowSuperAdmins}
                                    onCheckedChange={(checked) => handleMaintenanceChange("allowSuperAdmins", checked)}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="maintenance_allowed_emails">Admins d ecole autorises</Label>
                                <Textarea
                                    id="maintenance_allowed_emails"
                                    rows={4}
                                    placeholder={"admin@ecole.cm\nowner@centre.cm"}
                                    value={maintenanceForm.allowedAdminEmailsText}
                                    onChange={(e) => handleMaintenanceChange("allowedAdminEmailsText", e.target.value)}
                                />
                                <p className="text-xs text-muted-foreground">
                                    Un email par ligne, ou separes par virgule.
                                </p>
                            </div>

                            <div className="flex items-center justify-between rounded-xl border p-4">
                                <div className="space-y-1">
                                    <Label>Notifier les ecoles</Label>
                                    <div className="text-sm text-muted-foreground">
                                        Envoie une notification globale lors de l activation, la programmation ou la fin de maintenance.
                                    </div>
                                </div>
                                <Switch
                                    checked={maintenanceForm.notifySchools}
                                    onCheckedChange={(checked) => handleMaintenanceChange("notifySchools", checked)}
                                />
                            </div>
                        </CardContent>
                        <CardFooter className="flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs text-slate-500">
                                {maintenance?.startsAt
                                    ? `Debut prevu: ${new Date(maintenance.startsAt).toLocaleString("fr-FR")}`
                                    : "Aucune date programmee"}
                            </div>
                            <Button onClick={handleSaveMaintenance} disabled={isSavingMaintenance}>
                                {isSavingMaintenance && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Enregistrer le mode maintenance
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
