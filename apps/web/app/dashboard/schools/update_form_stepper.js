const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'page.tsx');
let content = fs.readFileSync(filePath, 'utf-8');

// If already converted to multi-step, skip
if (!content.includes('const [currentStep, setCurrentStep] = useState(1);')) {

    // 1. Add state for the stepper
    const stateHookToFind = `const [formData, setFormData] = useState<FormData>(emptyForm);`;
    content = content.replace(stateHookToFind, stateHookToFind + `\n    const [currentStep, setCurrentStep] = useState(1);`);

    const handleCreateToFind = `const handleCreate = async () => {`;
    const openCreateToFixReset = `onClick={() => { setFormData(emptyForm); setIsCreateOpen(true); }}`;
    content = content.replace(openCreateToFixReset, `onClick={() => { setFormData(emptyForm); setCurrentStep(1); setIsCreateOpen(true); }}`);


    // 2. Moduler l'affichage en 3 étapes.
    const stepsUI = `
                        {/* Stepper Header */}
                        <div className="flex items-center justify-between mb-6">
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
                            {/* connecting lines could go here via absolute, simplified for now */}
                        </div>

                        {currentStep === 1 && (
                            <div className="space-y-4">
`;

    // Replace the Section A start
    const sectionAStartRegex = /<div className="space-y-4">\s*<div className="flex items-center gap-2 pb-2 border-b">\s*<div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">A<\/div>\s*<h3 className="font-bold text-slate-800 uppercase tracking-tight text-sm">Informations de l'établissement<\/h3>\s*<\/div>/;
    content = content.replace(sectionAStartRegex, stepsUI + `<h3 className="font-bold text-slate-800 uppercase text-lg border-b pb-2">Informations de l'établissement</h3>`);

    // Replace Section B start
    const sectionBStartRegex = /<div className="space-y-4">\s*<div className="flex items-center gap-2 pb-2 border-b">\s*<div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">B<\/div>\s*<h3 className="font-bold text-slate-800 uppercase tracking-tight text-sm">Administrateur Principal<\/h3>\s*<\/div>/;
    const sectionBNew = `                        </div>)}
                        {currentStep === 2 && (
                        <div className="space-y-4 inline-block w-full">
                            <h3 className="font-bold text-slate-800 uppercase border-b pb-2 text-lg">Administrateur Principal</h3>`;
    content = content.replace(sectionBStartRegex, sectionBNew);

    // Replace Section C start
    const sectionCStartRegex = /<div className="space-y-4">\s*<div className="flex items-center gap-2 pb-2 border-b">\s*<div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">C<\/div>\s*<h3 className="font-bold text-slate-800 uppercase tracking-tight text-sm">Offre & Validité<\/h3>\s*<\/div>/;
    const sectionCNew = `                        </div>)}
                        {currentStep === 3 && (
                        <div className="space-y-4 inline-block w-full">
                            <h3 className="font-bold text-slate-800 uppercase border-b pb-2 text-lg">Offre & Validité</h3>`;
    content = content.replace(sectionCStartRegex, sectionCNew);

    // Closing the div before footer
    content = content.replace(/<\/div>\s*<DialogFooter>/, `</div>)}</div>\n                    <DialogFooter>`);

    // Adjust the footer buttons to include Précédent / Suivant
    const oldFooter = `<DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Annuler</Button>
                        <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={handleCreate} disabled={saving}>
                            {saving ? "Création..." : "Créer l'école"}
                        </Button>
                    </DialogFooter>`;
    const newFooter = `<DialogFooter className="flex justify-between w-full sm:justify-between">
                        <Button variant="ghost" onClick={() => setIsCreateOpen(false)}>Annuler</Button>
                        <div className="flex gap-2">
                            {currentStep > 1 && (
                                <Button variant="outline" onClick={() => setCurrentStep(p => p - 1)}>Précédent</Button>
                            )}
                            {currentStep < 3 ? (
                                <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={() => setCurrentStep(p => p + 1)}>Suivant</Button>
                            ) : (
                                <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={handleCreate} disabled={saving}>
                                    {saving ? "Création..." : "Créer l'école"}
                                </Button>
                            )}
                        </div>
                    </DialogFooter>`;
    content = content.replace(oldFooter, newFooter);

    fs.writeFileSync(filePath, content, 'utf-8');
    console.log('Successfully updated to a 3-step form wizard');
} else {
    console.log('Already updated.');
}
