"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
    ChevronLeft,
    Users,
    GraduationCap,
    Globe,
    Calendar,
    ArrowUpRight,
    Search
} from "lucide-react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";

export default function PlanSchoolsPage() {
    const { id } = useParams();
    const router = useRouter();
    const [schools, setSchools] = useState<any[]>([]);
    const [plan, setPlan] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const [planRes, schoolsRes] = await Promise.all([
                    api.get(`/plans/${id}`),
                    api.get(`/plans/${id}/schools`)
                ]);
                setPlan(planRes.data);
                setSchools(schoolsRes.data);
            } catch (error) {
                console.error("Failed to fetch data", error);
                router.push("/dashboard/plans");
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [id]);

    const filteredSchools = schools.filter(s =>
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.city?.toLowerCase().includes(search.toLowerCase())
    );

    if (loading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-10 w-32" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-64 w-full" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <Button
                    variant="ghost"
                    className="gap-2 pl-0"
                    onClick={() => router.back()}
                >
                    <ChevronLeft size={20} />
                    Retour aux plans
                </Button>
            </div>

            <Card className="border-l-4 border-l-indigo-600 shadow-sm">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle className="text-2xl font-bold">Écoles sous le plan : {plan?.name}</CardTitle>
                            <CardDescription>
                                {schools.length} établissement(s) utilisent actuellement cette offre.
                            </CardDescription>
                        </div>
                        <Badge className="bg-indigo-600">{(plan?.priceMonth || 0).toLocaleString()} FCFA / {plan?.durationDays}j</Badge>
                    </div>
                </CardHeader>
            </Card>

            <Card className="shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-lg">Liste des Établissements</CardTitle>
                    <div className="relative w-64">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <Input
                            placeholder="Rechercher une école..."
                            className="pl-9"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>École</TableHead>
                                <TableHead>Localisation</TableHead>
                                <TableHead className="text-center">Élèves</TableHead>
                                <TableHead>Statut</TableHead>
                                <TableHead>Expiration</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredSchools.length > 0 ? filteredSchools.map((school) => (
                                <TableRow key={school.id} className="hover:bg-slate-50/50">
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span className="font-bold">{school.name}</span>
                                            <span className="text-xs text-slate-400 font-mono">{school.id.substring(0, 8)}...</span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1.5 text-slate-600 text-sm">
                                            <Globe size={14} className="text-slate-400" />
                                            {school.city || "N/A"}, {school.country}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <Badge variant="secondary" className="gap-1 font-medium">
                                            <GraduationCap size={12} />
                                            {school._count?.students || 0}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant={school.subscriptionStatus === 'ACTIVE' ? 'success' : 'outline'}>
                                            {school.subscriptionStatus}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1.5 text-sm text-slate-500">
                                            <Calendar size={14} />
                                            {school.subscriptionEnd ? new Date(school.subscriptionEnd).toLocaleDateString() : 'N/A'}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                                            onClick={() => router.push(`/dashboard/schools/${school.id}`)}
                                        >
                                            <ArrowUpRight size={16} />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-10 text-slate-400 italic">
                                        Aucune école trouvée
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
