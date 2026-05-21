"use client";

import { useState } from "react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import api from "@/lib/api";
import { toast } from "sonner";
import { UserPlus, Loader2, Sparkles, User, MapPin, Contact } from "lucide-react";

interface StudentDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
}

export function StudentDialog({
    open,
    onOpenChange,
    onSuccess
}: StudentDialogProps) {
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("personal");
    const [formData, setFormData] = useState({
        firstName: "",
        lastName: "",
        name: "",
        gender: "",
        birthDate: "",
        email: "",
        phone: "",
        address: "",
        parentName: "",
        parentPhone: "",
    });

    const handleNext = (e: React.MouseEvent) => {
        e.preventDefault();
        if (activeTab === "personal") {
            // Auto generate 'name' if not set but we have first/lastName
            if (!formData.name && (formData.firstName || formData.lastName)) {
                setFormData({ ...formData, name: `${formData.firstName} ${formData.lastName}`.trim() });
            }
            setActiveTab("contact");
        } else if (activeTab === "contact") {
            setActiveTab("parents");
        }
    };

    const handlePrecedent = (e: React.MouseEvent) => {
        e.preventDefault();
        if (activeTab === "contact") setActiveTab("personal");
        if (activeTab === "parents") setActiveTab("contact");
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        // Ensure name is filled
        let finalData = { ...formData };
        if (!finalData.name) {
            finalData.name = `${finalData.firstName} ${finalData.lastName}`.trim();
        }
        
        if (!finalData.name) {
             return toast.error("Le nom est obligatoire.");
        }

        try {
            setLoading(true);
            await api.post("/students", finalData);
            toast.success("Étudiant créé avec succès !");
            onOpenChange(false);
            if (onSuccess) onSuccess();
            
            // Reset form
            setFormData({
                firstName: "", lastName: "", name: "", gender: "", birthDate: "", email: "", phone: "", address: "", parentName: "", parentPhone: ""
            });
            setActiveTab("personal");
            
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de la création de l'étudiant.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[600px] border-slate-100 shadow-2xl p-0 overflow-hidden rounded-2xl">
                <div className="bg-linear-to-tr from-indigo-600 to-indigo-500 p-6 text-white relative flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shrink-0 shadow-inner">
                        <UserPlus size={24} />
                    </div>
                    <div>
                        <DialogTitle className="text-xl font-bold text-white">Nouvel Étudiant</DialogTitle>
                        <DialogDescription className="text-indigo-100/80 text-xs mt-1">
                            Créez un nouveau profil étudiant en remplissant les informations ci-dessous.
                        </DialogDescription>
                    </div>
                    <Sparkles className="absolute top-6 right-6 opacity-20" size={40} />
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col">
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col">
                        <div className="px-6 pt-4 bg-slate-50/50 border-b border-slate-100">
                           <TabsList className="grid w-full grid-cols-3 bg-transparent h-auto p-0 gap-2">
                               <TabsTrigger 
                                   value="personal" 
                                   className="data-[state=active]:bg-white data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200 py-2.5 text-xs font-bold text-slate-500 data-[state=active]:text-indigo-600 rounded-lg transition-all"
                               >
                                   <User className="w-3.5 h-3.5 mr-1.5" /> Personnel
                               </TabsTrigger>
                               <TabsTrigger 
                                   value="contact"
                                   className="data-[state=active]:bg-white data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200 py-2.5 text-xs font-bold text-slate-500 data-[state=active]:text-indigo-600 rounded-lg transition-all"
                               >
                                   <MapPin className="w-3.5 h-3.5 mr-1.5" /> Contact
                               </TabsTrigger>
                               <TabsTrigger 
                                   value="parents"
                                   className="data-[state=active]:bg-white data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200 py-2.5 text-xs font-bold text-slate-500 data-[state=active]:text-indigo-600 rounded-lg transition-all"
                               >
                                   <Contact className="w-3.5 h-3.5 mr-1.5" /> Parents
                               </TabsTrigger>
                           </TabsList>
                        </div>

                        <div className="p-6 h-[280px] overflow-y-auto">
                            <TabsContent value="personal" className="mt-0 space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500">Prénom</Label>
                                        <Input 
                                            placeholder="Ex: Jean"
                                            className="h-11 bg-slate-50/50 border-slate-200"
                                            value={formData.firstName}
                                            onChange={(e) => setFormData({...formData, firstName: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500">Nom de famille *</Label>
                                        <Input 
                                            placeholder="Ex: Dupont"
                                            className="h-11 bg-slate-50/50 border-slate-200"
                                            value={formData.lastName}
                                            onChange={(e) => setFormData({...formData, lastName: e.target.value})}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500">Sexe</Label>
                                        <Select value={formData.gender} onValueChange={(v) => setFormData({...formData, gender: v})}>
                                            <SelectTrigger className="h-11 bg-slate-50/50 border-slate-200">
                                                <SelectValue placeholder="Sélectionner" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="M">Masculin</SelectItem>
                                                <SelectItem value="F">Féminin</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500">Date de naissance</Label>
                                        <Input 
                                            type="date"
                                            className="h-11 bg-slate-50/50 border-slate-200"
                                            value={formData.birthDate}
                                            onChange={(e) => setFormData({...formData, birthDate: e.target.value})}
                                        />
                                    </div>
                                </div>
                            </TabsContent>

                            <TabsContent value="contact" className="mt-0 space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500">Email</Label>
                                        <Input 
                                            type="email"
                                            placeholder="jean.dupont@email.com"
                                            className="h-11 bg-slate-50/50 border-slate-200"
                                            value={formData.email}
                                            onChange={(e) => setFormData({...formData, email: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500">Téléphone *</Label>
                                        <Input 
                                            type="tel"
                                            placeholder="+237 6XX XX XX XX"
                                            className="h-11 bg-slate-50/50 border-slate-200"
                                            value={formData.phone}
                                            onChange={(e) => setFormData({...formData, phone: e.target.value})}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500">Adresse Physique</Label>
                                    <Input 
                                        placeholder="Quartier, Rue, Ville..."
                                        className="h-11 bg-slate-50/50 border-slate-200"
                                        value={formData.address}
                                        onChange={(e) => setFormData({...formData, address: e.target.value})}
                                    />
                                </div>
                            </TabsContent>

                            <TabsContent value="parents" className="mt-0 space-y-4">
                                <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-lg mb-2">
                                    <p className="text-[11px] text-indigo-700 font-medium">
                                        Remplissez cette section si l'étudiant est mineur ou nécessite un contact d'urgence.
                                    </p>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500">Nom du Parent/Tuteur</Label>
                                    <Input 
                                        placeholder="Ex: Paul Dupont"
                                        className="h-11 bg-slate-50/50 border-slate-200"
                                        value={formData.parentName}
                                        onChange={(e) => setFormData({...formData, parentName: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500">Téléphone du Parent/Tuteur</Label>
                                    <Input 
                                        type="tel"
                                        placeholder="+237 6XX XX XX XX"
                                        className="h-11 bg-slate-50/50 border-slate-200"
                                        value={formData.parentPhone}
                                        onChange={(e) => setFormData({...formData, parentPhone: e.target.value})}
                                    />
                                </div>
                            </TabsContent>
                        </div>
                    </Tabs>

                    <DialogFooter className="px-6 py-4 border-t border-slate-50 bg-slate-50/30">
                        <div className="flex justify-between w-full">
                            <Button 
                                type="button" 
                                variant="outline" 
                                className="h-10 text-xs font-bold border-slate-200"
                                onClick={activeTab !== "personal" ? handlePrecedent : () => onOpenChange(false)}
                                disabled={loading}
                            >
                                {activeTab === "personal" ? "Annuler" : "Précédent"}
                            </Button>

                            {activeTab !== "parents" ? (
                                <Button 
                                    type="button" 
                                    className="h-10 px-6 bg-slate-800 hover:bg-slate-900 text-xs font-bold shadow-sm"
                                    onClick={handleNext}
                                >
                                    Suivant
                                </Button>
                            ) : (
                                <Button 
                                    type="submit" 
                                    className="h-10 px-6 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold shadow-md shadow-indigo-100"
                                    disabled={loading}
                                >
                                    {loading ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
                                    Créer le profil
                                </Button>
                            )}
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
