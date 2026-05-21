const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'page.tsx');
let content = fs.readFileSync(filePath, 'utf-8');

// The easiest way to fix the stepper logic without breaking the JSX structure natively is to wipe out the current stepper changes and redo them carefully, or better yet, just replace the whole Dialog section for "Create Modal".
// I will replace from `{/* Create Modal */}` to the end of its `<Dialog>`.

const newCreateModal = `            {/* Create Modal */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Créer une nouvelle école</DialogTitle>
                        <DialogDescription>Remplissez tous les champs obligatoires (*)</DialogDescription>
                    </DialogHeader>
                    {error && <div className="bg-red-50 text-red-600 px-4 py-2 rounded text-sm">{error}</div>}
                    
                    {/* Stepper Header */}
                    <div className="flex items-center justify-between mb-6 px-4">
                        {[
                            { num: 1, label: "École", title: "A" },
                            { num: 2, label: "Admin", title: "B" },
                            { num: 3, label: "Offre", title: "C" }
                        ].map((step) => (
                            <div key={step.num} className="flex flex-col items-center gap-2">
                                <div className={\`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-colors \${currentStep >= step.num ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400"}\`}>
                                    {step.title}
                                </div>
                                <span className={\`text-xs font-medium \${currentStep >= step.num ? "text-indigo-900" : "text-slate-400"}\`}>{step.label}</span>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-8 py-4">
                        {/* SECTION A: INFORMATIONS ECOLE */}
                        {currentStep === 1 && (
                            <div className="space-y-4 inline-block w-full">
                                <h3 className="font-bold text-slate-800 uppercase text-lg border-b pb-2">Informations de l'établissement</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Nom de l'école *</Label>
                                        <Input placeholder="ex: Lingua Academy" value={formData.name} onChange={e => f("name", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Pays *</Label>
                                        <Select value={formData.country} onValueChange={v => f("country", v)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>{AFRICAN_COUNTRIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Ville *</Label>
                                        <Input placeholder="Douala" value={formData.city} onChange={e => f("city", e.target.value)} />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Adresse physique</Label>
                                        <Input placeholder="ex: Rue 1.234, Akwa" value={formData.address} onChange={e => f("address", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Téléphone *</Label>
                                        <Input placeholder="+237 6XXXXXXXX" value={formData.phone} onChange={e => f("phone", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Email de contact *</Label>
                                        <Input placeholder="contact@ecole.cm" value={formData.contactEmail} onChange={e => f("contactEmail", e.target.value)} />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Site Web (optionnel)</Label>
                                        <Input placeholder="https://www.ecole.com" value={formData.website} onChange={e => f("website", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Fuseau horaire *</Label>
                                        <Select value={formData.timezone} onValueChange={v => f("timezone", v)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Devise *</Label>
                                        <Select value={formData.currency} onValueChange={v => f("currency", v)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="FCFA">FCFA (uniquement)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* SECTION B: ADMINISTRATEUR SCOLAIRE */}
                        {currentStep === 2 && (
                            <div className="space-y-4 inline-block w-full">
                                <h3 className="font-bold text-slate-800 uppercase border-b pb-2 text-lg">Administrateur Principal</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label>Prénom *</Label>
                                        <Input placeholder="Jean" value={formData.adminFirstName} onChange={e => f("adminFirstName", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Nom *</Label>
                                        <Input placeholder="Dupont" value={formData.adminLastName} onChange={e => f("adminLastName", e.target.value)} />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Email Professionnel *</Label>
                                        <Input type="email" placeholder="admin@ecole.cm" value={formData.adminEmail} onChange={e => f("adminEmail", e.target.value)} />
                                        <p className="text-[10px] text-slate-400 italic">Un email d'invitation sera envoyé automatiquement à cette adresse.</p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* SECTION C: OFFRE & VALIDITE */}
                        {currentStep === 3 && (
                            <div className="space-y-4 inline-block w-full">
                                <h3 className="font-bold text-slate-800 uppercase border-b pb-2 text-lg">Offre & Validité</h3>
                                <div className="space-y-4">
                                    <div className="space-y-1.5">
                                        <Label>Choisir un plan de démarrage</Label>
                                        <Select value={formData.planId} onValueChange={v => f("planId", v)}>
                                            <SelectTrigger><SelectValue placeholder="Sélectionner un plan" /></SelectTrigger>
                                            <SelectContent>{plans.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="flex items-start gap-3 bg-indigo-50 border border-indigo-100 rounded-lg p-4 transition-all hover:bg-indigo-100/50">
                                        <input
                                            type="checkbox"
                                            id="trial"
                                            checked={formData.startTrial}
                                            onChange={e => f("startTrial", e.target.checked)}
                                            className="w-5 h-5 accent-indigo-600 mt-0.5"
                                        />
                                        <label htmlFor="trial" className="flex-1 cursor-pointer">
                                            <span className="block font-bold text-indigo-900 text-sm">✨ Activer la période d'essai gratuite</span>
                                            <span className="block text-xs text-indigo-700/70 mt-1">
                                                Accès PREMIUM complet pendant 7 jours sans engagement. Facturation automatique à l'issue de l'essai si non résilié.
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                    
                    <DialogFooter className="flex justify-between w-full sm:justify-between items-center mt-6">
                        <Button variant="ghost" onClick={() => setIsCreateOpen(false)}>Annuler</Button>
                        <div className="flex gap-2">
                            {currentStep > 1 && (
                                <Button variant="outline" onClick={() => setCurrentStep(p => p - 1)}>Précédent</Button>
                            )}
                            {currentStep < 3 ? (
                                <Button className="bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => setCurrentStep(p => p + 1)}>
                                    Suivant
                                </Button>
                            ) : (
                                <Button className="bg-indigo-600 hover:bg-indigo-700 text-white" onClick={handleCreate} disabled={saving}>
                                    {saving ? "Création..." : "Créer l'école"}
                                </Button>
                            )}
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>`;

// Now find the `            {/* Create Modal */}` block until `            {/* Suspend Modal */ }`
const startIndex = content.indexOf('            {/* Create Modal */}');
const endIndex = content.indexOf('            {/* Suspend Modal */ }');

if (startIndex !== -1 && endIndex !== -1) {
    const before = content.substring(0, startIndex);
    const after = content.substring(endIndex);
    content = before + newCreateModal + '\n\n' + after;
    fs.writeFileSync(filePath, content, 'utf-8');
    console.log("Successfully replaced Create Modal entirely");
} else {
    console.error("Could not find Create Modal or Suspend Modal boundaries.");
}
