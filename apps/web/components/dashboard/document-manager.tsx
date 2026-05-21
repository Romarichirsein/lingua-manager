"use client";

import { useState, useEffect } from "react";
import { 
    FileText, 
    Upload, 
    Trash2, 
    Download, 
    Eye, 
    Plus, 
    AlertCircle,
    File,
    Search,
    Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { 
    Table, 
    TableBody, 
    TableCell, 
    TableHead, 
    TableHeader, 
    TableRow 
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import api from "@/lib/api";
import { toast } from "sonner";

interface Document {
    id: string;
    name: string;
    type: string;
    fileUrl: string;
    size: number | null;
    createdAt: string;
}

interface DocumentManagerProps {
    studentId: string;
    schoolId: string;
}

const DOCUMENT_TYPES = [
    { value: "IDENTITY", label: "Pièce d'identité" },
    { value: "DIPLOMA", label: "Diplôme / Certificat" },
    { value: "PHOTO", label: "Photo d'identité" },
    { value: "CONTRACT", label: "Contrat / Engagement" },
    { value: "MEDICAL", label: "Certificat Médical" },
    { value: "OTHER", label: "Autre" }
];

export function DocumentManager({ studentId, schoolId }: DocumentManagerProps) {
    const [documents, setDocuments] = useState<Document[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    
    const [newDoc, setNewDoc] = useState({
        name: "",
        type: "OTHER",
        fileUrl: "" // In a real app, this would be a File object
    });

    const fetchDocuments = async () => {
        try {
            setLoading(true);
            const response = await api.get(`/schools/${schoolId}/documents`, {
                params: { studentId }
            });
            setDocuments(response.data);
        } catch (error) {
            console.error("Failed to fetch documents", error);
            toast.error("Erreur lors du chargement des documents.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (studentId && schoolId) {
            fetchDocuments();
        }
    }, [studentId, schoolId]);

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newDoc.name || !newDoc.fileUrl) {
            toast.error("Veuillez remplir tous les champs.");
            return;
        }

        try {
            setUploading(true);
            await api.post(`/schools/${schoolId}/documents`, {
                ...newDoc,
                studentId,
                size: Math.floor(Math.random() * 1024 * 1024) // Simulated size
            });
            toast.success("Document ajouté avec succès !");
            setIsDialogOpen(false);
            setNewDoc({ name: "", type: "OTHER", fileUrl: "" });
            fetchDocuments();
        } catch (error) {
            console.error("Upload failed", error);
            toast.error("Erreur lors de l'ajout du document.");
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (docId: string) => {
        if (!window.confirm("Supprimer ce document définitivement ?")) return;

        try {
            await api.delete(`/schools/${schoolId}/documents/${docId}`);
            toast.success("Document supprimé.");
            fetchDocuments();
        } catch (error) {
            toast.error("Erreur lors de la suppression.");
        }
    };

    const filteredDocs = documents.filter(doc => 
        doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.type.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getDocTypeBadge = (type: string) => {
        const docType = DOCUMENT_TYPES.find(dt => dt.value === type);
        return (
            <Badge variant="outline" className="text-[10px] font-bold uppercase border-slate-200">
                {docType?.label || type}
            </Badge>
        );
    };

    const formatSize = (bytes: number | null) => {
        if (!bytes) return "N/A";
        const kb = bytes / 1024;
        if (kb > 1024) return `${(kb / 1024).toFixed(1)} MB`;
        return `${kb.toFixed(0)} KB`;
    };

    return (
        <Card className="border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-50 py-4 bg-slate-50/30">
                <div>
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                        <FileText size={18} className="text-indigo-600" /> Documents du Dossier
                    </CardTitle>
                    <CardDescription className="text-xs">Pièces justificatives, contrats et diplômes de l'élève.</CardDescription>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative w-48 hidden md:block">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <Input 
                            placeholder="Rechercher..." 
                            className="h-9 pl-9 text-xs rounded-lg border-slate-200 bg-white"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                    
                    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm" className="h-9 bg-indigo-600 hover:bg-indigo-700 font-bold text-xs shadow-sm">
                                <Plus size={16} className="mr-2" /> Nouveau Document
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-[425px]">
                            <DialogHeader>
                                <DialogTitle>Ajouter un document</DialogTitle>
                                <DialogDescription>Uploadez une pièce justificative au dossier de l'élève.</DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleUpload} className="space-y-4 py-4">
                                <div className="space-y-2">
                                    <Label htmlFor="doc-name">Nom du document</Label>
                                    <Input 
                                        id="doc-name" 
                                        placeholder="ex: Carte d'identité" 
                                        value={newDoc.name}
                                        onChange={(e) => setNewDoc({...newDoc, name: e.target.value})}
                                        required
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="doc-type">Type de document</Label>
                                    <Select 
                                        value={newDoc.type} 
                                        onValueChange={(val) => setNewDoc({...newDoc, type: val})}
                                    >
                                        <SelectTrigger id="doc-type">
                                            <SelectValue placeholder="Choisir le type" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {DOCUMENT_TYPES.map(type => (
                                                <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="doc-url">Lien du fichier (Simulation)</Label>
                                    <Input 
                                        id="doc-url" 
                                        placeholder="https://..." 
                                        value={newDoc.fileUrl}
                                        onChange={(e) => setNewDoc({...newDoc, fileUrl: e.target.value})}
                                        required
                                    />
                                    <p className="text-[10px] text-slate-400">Dans un environnement réel, un sélecteur de fichier serait utilisé.</p>
                                </div>
                                <DialogFooter className="pt-4">
                                    <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} disabled={uploading}>Annuler</Button>
                                    <Button type="submit" className="bg-indigo-600" disabled={uploading}>
                                        {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                                        Enregistrer
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {loading ? (
                    <div className="flex flex-col items-center justify-center p-20 gap-3">
                        <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
                        <p className="text-sm font-medium text-slate-400">Chargement des documents...</p>
                    </div>
                ) : documents.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-20 text-center">
                        <div className="h-16 w-16 rounded-full bg-slate-50 flex items-center justify-center mb-4">
                            <File className="h-8 w-8 text-slate-200" />
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">Aucun document</h3>
                        <p className="text-xs text-slate-500 mt-1 max-w-[240px]">Commencez par ajouter une pièce justificative ou un contrat pour cet élève.</p>
                        <Button variant="outline" size="sm" className="mt-6 border-slate-200 font-bold" onClick={() => setIsDialogOpen(true)}>
                            Ajouter le premier document
                        </Button>
                    </div>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50/50 border-b border-slate-100 h-11 pointer-events-none">
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400 pl-6">Document</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400">Type</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400">Date d'ajout</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right">Taille</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right pr-6">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredDocs.map(doc => (
                                <TableRow key={doc.id} className="group hover:bg-slate-50 transition-colors">
                                    <TableCell className="pl-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100/30">
                                                <FileText size={16} />
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-sm font-bold text-slate-900 truncate max-w-[200px]">{doc.name}</span>
                                                <span className="text-[10px] text-slate-400 font-medium font-mono uppercase truncate">{doc.id.substring(0, 8)}</span>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {getDocTypeBadge(doc.type)}
                                    </TableCell>
                                    <TableCell className="text-xs text-slate-600 font-medium">
                                        {new Date(doc.createdAt).toLocaleDateString("fr-FR", { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </TableCell>
                                    <TableCell className="text-right text-xs font-bold text-slate-500">
                                        {formatSize(doc.size)}
                                    </TableCell>
                                    <TableCell className="text-right pr-6">
                                        <div className="flex items-center justify-end gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50" asChild>
                                                <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer">
                                                    <Download size={14} />
                                                </a>
                                            </Button>
                                            <Button 
                                                variant="ghost" 
                                                size="icon" 
                                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                                                onClick={() => handleDelete(doc.id)}
                                            >
                                                <Trash2 size={14} />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
            {documents.length > 0 && (
                <div className="p-4 bg-slate-50/50 border-t border-slate-100 flex items-center gap-2">
                    <AlertCircle size={14} className="text-slate-400" />
                    <p className="text-[10px] text-slate-500 font-medium uppercase tracking-tight">Espace de stockage total utilisé : {formatSize(documents.reduce((acc, d) => acc + (d.size || 0), 0))}</p>
                </div>
            )}
        </Card>
    );
}
