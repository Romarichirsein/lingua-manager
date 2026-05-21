"use client"

import React from "react"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"

import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"

import { Label } from "@/components/ui/label"

import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/hooks/use-auth-store';
import api, { getApiErrorMessage } from '@/lib/api';

const loginSchema = z.object({
    email: z.string().email('Email invalide'),
    password: z.string().min(1, 'Le mot de passe est requis'),
    rememberMe: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
    const router = useRouter();
    const setAuth = useAuthStore((state: any) => state.setAuth);
    const [maintenance, setMaintenance] = React.useState<any>(null);

    const form = useForm<LoginFormValues>({
        resolver: zodResolver(loginSchema as any),
        defaultValues: {
            email: '',
            password: '',
            rememberMe: false,
        },
    });

    const [error, setError] = React.useState<string | null>(null);

    React.useEffect(() => {
        let cancelled = false;
        api.get('/settings/maintenance/public-status')
            .then((response) => {
                if (!cancelled) {
                    setMaintenance(response.data);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setMaintenance(null);
                }
            });

        return () => {
            cancelled = true;
        };
    }, []);

    const onSubmit = async (data: LoginFormValues) => {
        setError(null);
        try {
            const response = await api.post('/auth/login', data);
            const { user, access_token, refresh_token } = response.data;

            setAuth(user, access_token, refresh_token);
            try {
                const configuration = await api.get('/schools/my-school/configuration');
                const shouldOnboard =
                    user?.role !== 'SUPER_ADMIN' &&
                    configuration?.data?.onboardingCompleted === false;
                router.push(shouldOnboard ? '/onboarding' : '/dashboard');
            } catch {
                router.push('/dashboard');
            }
        } catch (err: any) {
            console.warn('Login failed', {
                message: getApiErrorMessage(err, 'Une erreur est survenue lors de la connexion'),
            });
            setError(getApiErrorMessage(err, 'Une erreur est survenue lors de la connexion'));
        }
    };

    const onInvalid = (errors: any) => {
        console.warn('Validation failed', errors);
        setError("Veuillez remplir correctement tous les champs.");
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
            <div className="w-full max-w-md space-y-8">
                <div className="text-center">
                    <h1 className="text-4xl font-heading font-bold text-foreground">LinguaManager</h1>
                    <p className="mt-2 text-muted-foreground">Connexion a votre espace ecole.</p>
                </div>
                {maintenance?.enabled && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 shadow-sm">
                        <p className="font-semibold uppercase tracking-[0.16em] text-amber-700">
                            {maintenance?.isActive ? "Maintenance active" : "Maintenance planifiee"}
                        </p>
                        <p className="mt-2">{maintenance?.message}</p>
                        <p className="mt-2 text-xs text-amber-800/80">
                            {maintenance?.startsAt
                                ? `Debut prevu: ${new Date(maintenance.startsAt).toLocaleString("fr-FR")}`
                                : "Debut immediat"}
                            {maintenance?.estimatedDurationHours
                                ? ` • Duree estimee: ${maintenance.estimatedDurationHours} h`
                                : ""}
                        </p>
                    </div>
                )}
                <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="w-full">
                    <Card>
                        <CardHeader>
                            <CardTitle>Connexion</CardTitle>
                            <CardDescription>Accedez a votre dashboard ecole et reprenez vos operations.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder="admin@school.com"
                                    {...form.register("email")}
                                />
                                {form.formState.errors.email && (
                                    <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                                )}
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="password">Mot de passe</Label>
                                    <Link
                                        href="/forgot-password"
                                        className="text-sm font-medium text-primary hover:underline hover:cursor-pointer"
                                    >
                                        Mot de passe oublie ?
                                    </Link>
                                </div>
                                <Input id="password" type="password" {...form.register("password")} className="shadow-sm" />
                                {form.formState.errors.password && (
                                    <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
                                )}
                            </div>
                            <label className="flex items-center gap-2 text-sm text-slate-600">
                                <input type="checkbox" {...form.register("rememberMe")} />
                                Se souvenir de moi pendant 30 jours
                            </label>
                        </CardContent>
                        <CardFooter className="flex flex-col gap-4">
                            {error && (
                                <p className="text-sm font-medium text-destructive text-center w-full bg-destructive/10 p-2 rounded">
                                    {error}
                                </p>
                            )}
                            <Button 
                                type="submit" 
                                className="w-full text-md font-semibold font-heading h-11 cursor-pointer"
                                disabled={form.formState.isSubmitting}
                            >
                                {form.formState.isSubmitting ? "Connexion..." : "Se connecter"}
                            </Button>
                            <p className="text-center text-sm text-slate-500">
                                Vous n&apos;avez pas encore d&apos;espace ecole ?{" "}
                                <Link href="/signup" className="font-semibold text-primary hover:underline">
                                    Creer un compte
                                </Link>
                            </p>
                        </CardFooter>
                    </Card>
                </form>
            </div>
        </div>
    )
}
