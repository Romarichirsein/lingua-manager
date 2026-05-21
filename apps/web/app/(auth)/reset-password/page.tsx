"use client"

import React, { Suspense } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { ArrowLeft, CheckCircle2, Lock, Eye, EyeOff } from "lucide-react"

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
import api, { getApiErrorMessage } from '@/lib/api'

const resetPasswordSchema = z.object({
    password: z.string().min(8, 'Le mot de passe doit faire au moins 8 caractères'),
    confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
});

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

function ResetPasswordContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const token = searchParams.get('token');

    const [isLoading, setIsLoading] = React.useState(false);
    const [isSubmitted, setIsSubmitted] = React.useState(false);
    const [showPassword, setShowPassword] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const form = useForm<ResetPasswordValues>({
        resolver: zodResolver(resetPasswordSchema as any),
        defaultValues: {
            password: '',
            confirmPassword: '',
        },
    });

    const onSubmit = async (data: ResetPasswordValues) => {
        if (!token) {
            setError("Le jeton de réinitialisation est manquant.");
            return;
        }

        setIsLoading(true);
        setError(null);
        try {
            await api.post('/auth/reset-password', {
                token,
                password: data.password
            });
            setIsSubmitted(true);
            setTimeout(() => {
                router.push('/login');
            }, 3000);
        } catch (err: any) {
            console.warn('Password reset failed', {
                message: getApiErrorMessage(err, 'Lien invalide ou expire.'),
            });
            setError(getApiErrorMessage(err, 'Lien invalide ou expire.'));
        } finally {
            setIsLoading(false);
        }
    };

    if (!token && !isSubmitted) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-background p-6">
                <Card className="w-full max-w-md text-center">
                    <CardHeader>
                        <CardTitle className="text-destructive font-heading">Lien invalide</CardTitle>
                        <CardDescription>
                            Ce lien de réinitialisation est incomplet ou corrompu. Veuillez en demander un nouveau.
                        </CardDescription>
                    </CardHeader>
                    <CardFooter>
                        <Button asChild variant="outline" className="w-full">
                            <Link href="/forgot-password">Demander un nouveau lien</Link>
                        </Button>
                    </CardFooter>
                </Card>
            </div>
        );
    }

    if (isSubmitted) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-background p-6">
                <Card className="w-full max-w-md text-center border-emerald-100 bg-emerald-50/10">
                    <CardHeader>
                        <div className="flex justify-center mb-4">
                            <div className="rounded-full bg-emerald-100 p-3">
                                <CheckCircle2 className="h-10 w-10 text-emerald-600" />
                            </div>
                        </div>
                        <CardTitle className="text-2xl text-emerald-900">Mot de passe modifié !</CardTitle>
                        <CardDescription className="text-emerald-700 mt-2">
                            Votre mot de passe a été réinitialisé avec succès. Vous allez être redirigé vers la page de connexion.
                        </CardDescription>
                    </CardHeader>
                    <CardFooter>
                        <Button asChild className="w-full bg-emerald-600 hover:bg-emerald-700">
                            <Link href="/login">Se connecter maintenant</Link>
                        </Button>
                    </CardFooter>
                </Card>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
            <div className="w-full max-w-md space-y-8">
                <div className="text-center">
                    <h1 className="text-4xl font-heading font-bold text-foreground">LinguaManager</h1>
                    <p className="mt-2 text-muted-foreground">Définition du nouveau mot de passe</p>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Réinitialisation</CardTitle>
                        <CardDescription>Choisissez un mot de passe fort pour sécuriser votre accès.</CardDescription>
                    </CardHeader>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="password">Nouveau mot de passe</Label>
                                <div className="relative">
                                    <Input
                                        id="password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Min. 8 caractères"
                                        disabled={isLoading}
                                        {...form.register("password")}
                                        className="pr-10"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                    >
                                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                                {form.formState.errors.password && (
                                    <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                                <Input
                                    id="confirmPassword"
                                    type="password"
                                    placeholder="Répétez le mot de passe"
                                    disabled={isLoading}
                                    {...form.register("confirmPassword")}
                                />
                                {form.formState.errors.confirmPassword && (
                                    <p className="text-xs text-destructive">{form.formState.errors.confirmPassword.message}</p>
                                )}
                            </div>
                        </CardContent>
                        <CardFooter className="flex flex-col gap-4">
                            {error && (
                                <p className="text-sm font-medium text-destructive text-center w-full bg-destructive/10 p-2 rounded">
                                    {error}
                                </p>
                            )}
                            <Button type="submit" className="w-full h-11 font-semibold" disabled={isLoading}>
                                {isLoading ? "Certification en cours..." : "Réinitialiser le mot de passe"}
                            </Button>
                        </CardFooter>
                    </form>
                </Card>
            </div>
        </div>
    );
}

export default function ResetPasswordPage() {
    return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-background p-6">Chargement...</div>}>
            <ResetPasswordContent />
        </Suspense>
    )
}

