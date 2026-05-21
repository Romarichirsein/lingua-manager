'use client';

import { useState, useEffect } from 'react';
import api, { getApiErrorMessage } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, History, RefreshCw } from 'lucide-react';

interface AuditLog {
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    userId: string;
    userEmail: string;
    details: any;
    createdAt: string;
    school?: { name: string };
}

export default function AuditLogsPage() {
    const [mounted, setMounted] = useState(false);
    useEffect(() => { setMounted(true); }, []);

    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    const fetchLogs = async () => {
        setLoading(true);
        try {
            const res = await api.get('/audit');
            const data = res.data;
            if (Array.isArray(data)) {
                setLogs(data);
            } else if (data && Array.isArray(data.logs)) {
                setLogs(data.logs);
            } else {
                setLogs([]);
            }
        } catch (error) {
            console.warn('Failed to fetch audit logs', {
                message: getApiErrorMessage(error, 'Impossible de charger les journaux d\'audit.'),
            });
            setLogs([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (mounted) fetchLogs();
    }, [mounted]);

    if (!mounted) return null;

    const filteredLogs = Array.isArray(logs) ? logs.filter(log =>
        log.userEmail?.toLowerCase().includes(search.toLowerCase()) ||
        log.action?.toLowerCase().includes(search.toLowerCase()) ||
        log.entityType?.toLowerCase().includes(search.toLowerCase()) ||
        log.school?.name?.toLowerCase().includes(search.toLowerCase())
    ) : [];

    return (
        <div className="p-6 space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-bold tracking-tight">Journaux d'Audit</h1>
                <Button onClick={fetchLogs} variant="outline" size="sm">
                    <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                    Actualiser
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-lg flex items-center">
                        <History className="mr-2 h-5 w-5 text-primary" />
                        Historique des actions administratives
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="mb-4 relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Rechercher par utilisateur, action ou entité..."
                            className="pl-10"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>

                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Utilisateur</TableHead>
                                    <TableHead>Action</TableHead>
                                    <TableHead>Entité</TableHead>
                                    <TableHead>École</TableHead>
                                    <TableHead>Détails</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading && (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center py-10">
                                            Chargement...
                                        </TableCell>
                                    </TableRow>
                                )}
                                {!loading && filteredLogs.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center py-10">
                                            Aucun journal trouvé.
                                        </TableCell>
                                    </TableRow>
                                )}
                                {filteredLogs.map((log) => (
                                    <TableRow key={log.id}>
                                        <TableCell className="whitespace-nowrap">
                                            {new Date(log.createdAt).toLocaleString()}
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm font-medium">{log.userEmail}</div>
                                            <div className="text-xs text-muted-foreground">{log.userId}</div>
                                        </TableCell>
                                        <TableCell>
                                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-secondary text-secondary-foreground">
                                                {log.action}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            {log.entityType} ({log.entityId?.slice(0, 8)}...)
                                        </TableCell>
                                        <TableCell>
                                            {log.school?.name || <span className="text-slate-300">—</span>}
                                        </TableCell>
                                        <TableCell className="max-w-xs overflow-hidden text-ellipsis">
                                            <pre className="text-[10px] text-muted-foreground bg-muted p-1 rounded">
                                                {JSON.stringify(log.details, null, 2)}
                                            </pre>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
