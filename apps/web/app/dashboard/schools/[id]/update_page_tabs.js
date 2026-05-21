const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'page.tsx');
let content = fs.readFileSync(filePath, 'utf-8');

// 1. Add state variable for overviewStats
// Find `const [documents, setDocuments] = useState<any[]>([]);`
if (!content.includes('const [overviewStats, setOverviewStats] = useState<any>(null);')) {
    content = content.replace(
        /const \[documents, setDocuments\] = useState<any\[\]>\(\[\]\);/,
        `const [overviewStats, setOverviewStats] = useState<any>(null);\n    const [documents, setDocuments] = useState<any[]>([]);`
    );
}

// 2. Change activeTab default
content = content.replace(
    /const \[activeTab, setActiveTab\] = useState\("subscription"\);/,
    `const [activeTab, setActiveTab] = useState("overview");`
);

// 3. fetchOverviewStats inside fetchSchool or just add it to useEffect
if (!content.includes('fetchOverviewStats')) {
    content = content.replace(
        /const fetchSchool = async \(\) => {[\s\S]*?};/,
        `$&
    const fetchOverviewStats = async () => {
        try {
            const response = await api.get(\`/schools/\${id}/overview-stats\`);
            setOverviewStats(response.data);
        } catch (error) {
            console.error("Failed to fetch overview stats", error);
        }
    };`
    );

    content = content.replace(
        /fetchSchool\(\);/,
        `fetchSchool();
        fetchOverviewStats();`
    );
}

// 4. Update TabsList
const newTabsList = `<TabsList className="bg-slate-100 p-1 mb-6 flex flex-wrap h-auto gap-1">
                    <TabsTrigger value="overview" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">Aperçu</TabsTrigger>
                    <TabsTrigger value="subscription" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">Abonnement</TabsTrigger>
                    <TabsTrigger value="users" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">Utilisateurs</TabsTrigger>
                    <TabsTrigger value="renewals" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">Demandes de renouvellement</TabsTrigger>
                    <TabsTrigger value="audit" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">Journal d'audit</TabsTrigger>
                </TabsList>`;
content = content.replace(/<TabsList className="bg-slate-100 p-1 mb-6 flex flex-wrap h-auto gap-1">[\s\S]*?<\/TabsList>/, newTabsList);

// 5. Extract "Pending Requests Section" out of subscription tab
const pendingRequestsRegex = /{[\s\S]*?Demandes de renouvellement en attente[\s\S]*?<\/Card>\r?\n\s*?}\r?\n\r?\n\s*<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">/;
let pendingRequestsMatch = content.match(pendingRequestsRegex);

if (pendingRequestsMatch) {
    let matchedStr = pendingRequestsMatch[0];
    let extractedRequests = matchedStr.replace(/\s*<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">$/, '');

    content = content.replace(matchedStr, '<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">');

    // Remove Documents tab block 
    // We can just use string replace cautiously
    content = content.replace(/{\/\* DOCUMENTS TAB \*\/}[\s\S]*?{\/\* RAPPORTS TAB \*\/}/, '{/* RAPPORTS TAB */}');

    // Remove Reports tab block
    content = content.replace(/{\/\* RAPPORTS TAB \*\/}[\s\S]*?{\/\* AUDIT TAB \*\/}/, '{/* AUDIT TAB */}');

    // Insert overview tab content right after </TabsList>
    const overviewTabContent = `
                {/* APERCU TAB */}
                <TabsContent value="overview">
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                            <Card className="shadow-sm border-slate-100">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-500 uppercase tracking-wider">
                                        Total Apprenants
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-black text-slate-800">{overviewStats?.totalStudents || 0}</div>
                                </CardContent>
                            </Card>
                            <Card className="shadow-sm border-slate-100">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-emerald-600 uppercase tracking-wider">
                                        Apprenants Actifs
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-black text-emerald-600">{overviewStats?.activeStudents || 0}</div>
                                </CardContent>
                            </Card>
                            <Card className="shadow-sm border-slate-100 bg-indigo-50 border-indigo-100">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-indigo-800 uppercase tracking-wider">
                                        Paiements ce Mois
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-black text-indigo-700">{(overviewStats?.paymentsThisMonth || 0).toLocaleString('fr-CM')} FCFA</div>
                                </CardContent>
                            </Card>
                            <Card className="shadow-sm border-slate-100">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-500 uppercase tracking-wider">
                                        Utilisateurs / Staff
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-3xl font-black text-slate-800">{overviewStats?.totalUsers || school.users?.length || 0}</div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </TabsContent>
  `;
    content = content.replace(/<\/TabsList>/, '</TabsList>' + overviewTabContent);

    // Insert renewals tab context before audit tab
    const renewalsTabContent = `
                {/* RENEWALS TAB */}
                <TabsContent value="renewals">
                    ` + extractedRequests.replace(/{\/\*/, '').replace(/\*\/}/, '').trim() + `
                    {school.renewalRequests?.length === 0 && (
                        <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-100">
                            Aucune demande de renouvellement pour cette école.
                        </div>
                    )}
                </TabsContent>
  `;
    content = content.replace(/{\/\* AUDIT TAB \*\//, renewalsTabContent + '\n\n                {/* AUDIT TAB */');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Update successful');
