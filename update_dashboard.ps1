$path = "c:\Users\COMPUTER STORES\Downloads\projets ia\Sass ia\Lingua manager\apps\web\app\dashboard\page.tsx"
$content = Get-Content $path -Raw

# 1. Update fetchStats and useEffect
$oldStats = '    useEffect(() => {
        const fetchStats = async (isManual = false) => {
            try {
                if (isManual) setIsRefreshing(true);
                else setLoading(true);
                if (isSchoolUser) {
                    const r = await api.get(`/dashboard/school/stats?period=${period}`);
                    setStats(r.data);
                } else if (isSuperAdmin) {
                    const r = await api.get(`/dashboard/superadmin/stats?period=${period}`);
                    setStats(r.data);
                }
            } catch (e) {
                console.error("Erreur stats:", e);
            } finally {
                setLoading(false);
                setIsRefreshing(false);
            }
        };
        if (mounted && user) fetchStats();

        let interval: any;
        if (mounted && user && isSuperAdmin) {
            interval = setInterval(() => {
                fetchStats(false);
            }, 60000);
        }

        return () => {
            if (interval) clearInterval(interval);
        };
    }, [user, isSchoolUser, isSuperAdmin, mounted, period]);'

$newStats = '    const fetchStats = async (isManual = false) => {
        try {
            if (isManual) setIsRefreshing(true);
            else setLoading(true);

            if (isSchoolUser) {
                const r = await api.get(`/dashboard/school/stats?period=${period}`);
                setStats(r.data);
            } else if (isSuperAdmin) {
                const r = await api.get(`/dashboard/superadmin/stats?period=${period}`);
                setStats(r.data);
            }
            setLastUpdated(new Date());
        } catch (e) {
            console.error("Erreur stats:", e);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    };

    useEffect(() => {
        if (mounted && user) fetchStats();

        let interval: any;
        if (mounted && user && isSuperAdmin) {
            interval = setInterval(() => {
                fetchStats(false);
            }, 60000);
        }

        return () => {
            if (interval) clearInterval(interval);
        };
    }, [user, isSchoolUser, isSuperAdmin, mounted, period]);'

if ($content.Contains($oldStats)) {
    $content = $content.Replace($oldStats, $newStats)
    Write-Host "Stats block replaced."
} else {
    Write-Host "Stats block NOT found. Checking for variations..."
}

# 2. Update Header
$oldHeader = '                <div className="flex items-center gap-3">
                    <div className="flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm h-10 items-center">'

$newHeader = '                <div className="flex items-center gap-3">
                    {lastUpdated && (
                        <span className="text-[10px] text-slate-400 font-medium hidden md:block">
                            Mis à jour à {lastUpdated.toLocaleTimeString()}
                        </span>
                    )}
                    <Button 
                        variant="outline" 
                        size="icon" 
                        className={`h-10 w-10 ${isRefreshing ? "animate-spin" : ""}`}
                        onClick={() => fetchStats(true)}
                        disabled={isRefreshing}
                    >
                        <RefreshCcw size={16} className="text-slate-500" />
                    </Button>
                    <div className="flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm h-10 items-center">'

if ($content.Contains($oldHeader)) {
    $content = $content.Replace($oldHeader, $newHeader)
    Write-Host "Header block replaced."
} else {
    Write-Host "Header block NOT found."
}

$content | Set-Content $path -NoNewline
