const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'page.tsx');
let content = fs.readFileSync(filePath, 'utf-8');

// 1. Change 7 jours to 5 jours
content = content.replace(/Expirations dans 7 jours/g, "Expirations dans 5 jours");
content = content.replace(/7 prochains jours/g, "5 prochains jours");

// 2. Add "urgentPendingRequests" section under "expiringSchools" section if it doesn't exist
if (!content.includes('Demandes urgentes (+24h)')) {
    const expiringSchoolsRegex = /{\/\* Expiring soon \*\/}[\s\S]*?<\/Card>/;
    const match = content.match(expiringSchoolsRegex);

    if (match) {
        const newSection = `
                {/* Urgent Pending Requests */}
                <Card className="border-slate-200 shadow-sm transition-all hover:border-red-200 mt-6">
                    <CardHeader className="pb-2 border-b border-slate-100 bg-slate-50/50">
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                            <Clock size={16} className="text-red-500" /> Demandes urgentes (+24h)
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3">
                        {!stats?.alerts?.urgentPendingRequests?.length ? (
                            <p className="text-sm text-slate-400">Aucune demande en attente depuis plus de 24h ✅</p>
                        ) : (
                            <div className="space-y-2">
                                {stats.alerts.urgentPendingRequests.map((r: any) => (
                                    <div key={r.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                                        <div>
                                            <p className="text-sm font-medium text-slate-800">{r.school?.name || "École inconnue"}</p>
                                            <p className="text-xs text-slate-400">
                                                Plan : <Badge className="text-[10px] bg-slate-100 text-slate-600">{r.plan?.name || "—"}</Badge> • Demandé il y a <RelativeTime date={r.requestedAt} />
                                            </p>
                                        </div>
                                        <Link href={'/dashboard/renewal-requests'}>
                                            <Button size="sm" variant="outline" className="h-7 text-xs border-red-200 text-red-600 hover:bg-red-50">Traiter</Button>
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>`;

        content = content.replace(match[0], match[0] + newSection);
    }
}

// Ensure the outer div stacks them properly by removing it from the grid cell if needed, 
// actually the current structure is:
// <div className="grid gap-6 lg:grid-cols-2">
//    <Card 1: expiring /> (now + urgent) <-- Wait, if I just append to the DOM tree, it might break the grid if not enclosed properly. 
// "Card 1" and "Card 2: activity" are direct children of the two-column grid.
// Let's modify the grid to just wrap the left columns in a div.

if (!content.includes('div className="grid gap-6 lg:grid-cols-2"')) {
    // Already modified or not found? 
} else {
    // Wrap expiring and urgent in a flex column div
    content = content.replace(
        /{\/\* Expiring soon \*\/}([\s\S]*?){\/\* Recent Activity \*\//,
        '<div className="flex flex-col gap-6">\n{/* Expiring soon */}$1</div>\n{/* Recent Activity */'
    );
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Dashboard UI updated');
