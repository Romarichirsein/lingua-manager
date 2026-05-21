"use client";

import { useState, useEffect } from "react";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Loader2, Palette, Image as ImageIcon, Save } from "lucide-react";

export default function BrandingPage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [branding, setBranding] = useState({
        logoUrl: "",
        primaryColor: "#1e40af",
        brandName: "LinguaManager"
    });

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const res = await api.get("/settings");
            const settings = res.data;

            const logo = settings.find((s: any) => s.key === "brand_logo")?.value || "";
            const color = settings.find((s: any) => s.key === "brand_primary_color")?.value || "#1e40af";
            const name = settings.find((s: any) => s.key === "brand_name")?.value || "LinguaManager";

            setBranding({ logoUrl: logo, primaryColor: color, brandName: name });
        } catch (error) {
            toast.error("Erreur lors du chargement des préférences");
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            // Update using bulk to ensure brandName is saved as well, if the backend bulk endpoint is supported
            await api.post("/settings/bulk", [
                { key: "brand_logo", value: branding.logoUrl },
                { key: "brand_primary_color", value: branding.primaryColor },
                { key: "brand_name", value: branding.brandName }
            ]);
            toast.success("Branding mis à jour avec succès");
        } catch (error) {
            toast.error("Erreur lors de la mise à jour du branding");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full">
                <Loader2 className="animate-spin h-8 w-8 text-indigo-600" />
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6 max-w-4xl">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Personnalisation (Branding)</h1>
                <p className="text-slate-500">Gérez l'identité visuelle de la plateforme.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="border-slate-200">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Palette size={20} className="text-indigo-600" /> Identité Visuelle
                        </CardTitle>
                        <CardDescription>
                            Configurez les couleurs et le nom de l'application.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="brandName">Nom de la Plateforme</Label>
                            <Input
                                id="brandName"
                                value={branding.brandName}
                                onChange={(e) => setBranding({ ...branding, brandName: e.target.value })}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="primaryColor">Couleur Primaire</Label>
                            <div className="flex gap-4">
                                <Input
                                    id="primaryColorPicker"
                                    type="color"
                                    className="w-16 p-1 h-10 cursor-pointer"
                                    value={branding.primaryColor}
                                    onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                                />
                                <Input
                                    id="primaryColor"
                                    value={branding.primaryColor}
                                    onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                                    className="flex-1"
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-slate-200">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <ImageIcon size={20} className="text-indigo-600" /> Logo
                        </CardTitle>
                        <CardDescription>
                            URL du logo principal affiché sur la plateforme.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="logoUrl">URL du Logo</Label>
                            <Input
                                id="logoUrl"
                                placeholder="https://..."
                                value={branding.logoUrl}
                                onChange={(e) => setBranding({ ...branding, logoUrl: e.target.value })}
                            />
                        </div>
                        {branding.logoUrl && (
                            <div className="mt-4 p-4 border rounded-lg bg-slate-50 flex items-center justify-center h-32">
                                <img
                                    src={branding.logoUrl}
                                    alt="Prévisualisation Logo"
                                    className="max-h-full max-w-full object-contain"
                                    onError={(e) => (e.currentTarget.style.display = "none")}
                                />
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <div className="flex justify-end">
                <Button
                    onClick={handleSave}
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2"
                >
                    {saving ? <Loader2 className="animate-spin h-4 w-4" /> : <Save size={16} />}
                    Enregistrer les modifications
                </Button>
            </div>
        </div>
    );
}
