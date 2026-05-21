const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'page.tsx');
let content = fs.readFileSync(filePath, 'utf-8');

// 1. Update ApiPlan interface
content = content.replace(/price: number;/g, "priceMonth: number;\n    priceYear?: number;\n    isActive?: boolean;\n    createdAt?: string;");

// 2. Fix getFeatures to handle stringified JSON
const getFeaturesOld = `function getFeatures(plan: ApiPlan): Record<string, boolean> {
    if (plan.features && typeof plan.features === "object") return plan.features as Record<string, boolean>;
    const key = plan.name.toUpperCase() as keyof typeof DEFAULT_FEATURES;`;
const getFeaturesNew = `function getFeatures(plan: ApiPlan): Record<string, boolean> {
    if (plan.features && typeof plan.features === "string") {
        try { return JSON.parse(plan.features) as Record<string, boolean>; } catch (e) { console.error(e); }
    }
    if (plan.features && typeof plan.features === "object") return plan.features as Record<string, boolean>;
    const key = plan.name.toUpperCase() as keyof typeof DEFAULT_FEATURES;`;
content = content.replace(getFeaturesOld, getFeaturesNew);

// 3. Update form state and `openEdit`
content = content.replace(/const \[formPrice, setFormPrice\] = useState\(0\);/g, "const [formPrice, setFormPrice] = useState(0);\n    const [formIsActive, setFormIsActive] = useState(true);");

const openEditOld = `    const openEdit = (plan: ApiPlan) => {
        setEditPlan(plan);
        setFormPrice(plan.price);
        setFormFeatures(getFeatures(plan));
        const mu = plan.maxUsers;
        setFormMaxUsers(!mu || mu >= 999 ? "unlimited" : mu === 1 ? "1" : "3");
    };`;
const openEditNew = `    const openEdit = (plan: ApiPlan) => {
        setEditPlan(plan);
        setFormPrice(plan.priceMonth || 0);
        setFormFeatures(getFeatures(plan));
        setFormIsActive(plan.isActive !== false);
        const mu = plan.maxUsers;
        setFormMaxUsers(!mu || mu >= 999 ? "unlimited" : mu === 1 ? "1" : "3");
    };`;
content = content.replace(openEditOld, openEditNew);

// 4. Update `saveEdit` payload
const saveEditOld = `            await api.patch(\`/plans/\${editPlan.id}\`, {
                price: formPrice,
                features: formFeatures,
                maxUsers,
            });`;
const saveEditNew = `            await api.patch(\`/plans/\${editPlan.id}\`, {
                priceMonth: formPrice,
                features: formFeatures,
                maxUsers,
                isActive: formIsActive,
            });`;
content = content.replace(saveEditOld, saveEditNew);

// 5. Update render interpolations for price
content = content.replace(/plan\.price\.toLocaleString/g, "(plan.priceMonth || 0).toLocaleString");
content = content.replace(/p\.price\.toLocaleString/g, "(p.priceMonth || 0).toLocaleString");

// 6. Add plan status toggle in Edit Modal, below "Max users" block
const formBlockEndRegex = /1 = Admin uniquement · 3 = Admin \+ 2 Secrétaires · Illimité = tous rôles\s*<\/p>\s*<\/div>/;
const formBlockEndMatch = content.match(formBlockEndRegex);

if (formBlockEndMatch && !content.includes('Statut du plan')) {
    const statusSection = `
                        {/* Plan Status */}
                        <div className="pt-4 border-t">
                            <Label className="mb-3 block">Statut du plan</Label>
                            <label className="flex items-center gap-3 p-3 rounded-lg border cursor-pointer hover:bg-slate-50 transition-colors w-max">
                                <div
                                    className={\`w-10 h-6 rounded-full relative transition-colors cursor-pointer \${formIsActive ? "bg-emerald-500" : "bg-slate-300"}\`}
                                    onClick={() => setFormIsActive(!formIsActive)}
                                >
                                    <div
                                        className={\`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform \${formIsActive ? "translate-x-4" : "translate-x-0.5"}\`}
                                    />
                                </div>
                                <div>
                                    <span className="text-sm font-medium text-slate-800">{formIsActive ? "Actif & Visible" : "Inactif (Masqué)"}</span>
                                    <p className="text-xs text-slate-500">Les écoles existantes conservent leur plan même inactif.</p>
                                </div>
                            </label>
                        </div>`;

    content = content.replace(formBlockEndMatch[0], formBlockEndMatch[0] + statusSection);
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Plans page UI updated successfully');
