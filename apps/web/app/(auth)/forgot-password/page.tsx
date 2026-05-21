"use client"

import React from "react"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { ArrowLeft, CheckCircle2 } from "lucide-react"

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

const forgotPasswordSchema = z.object({
    email: z.string().email('Email invalide'),
});

type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
    const [isLoading, setIsLoading] = React.useState(false);
    const [isSubmitted, setIsSubmitted] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const form = useForm<ForgotPasswordValues>({
        resolver: zodResolver(forgotPasswordSchema as any),
        defaultValues: {
            email: '',
        },
    });

    const onSubmit = async (data: ForgotPasswordValues) => {
        setIsLoading(true);
        setError(null);
        try {
            await api.post('/auth/forgot-password', data);
            setIsSubmitted(true);
        } catch (err: any) {
            console.warn('Reset request failed', {
                message: getApiErrorMessage(err, 'Une erreur est survenue. Veuillez reessayer.'),
            });
            setError(getApiErrorMessage(err, 'Une erreur est survenue. Veuillez reessayer.'));
        } finally {
            setIsLoading(false);
        }
    };

    if (isSubmitted) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-background p-6">
                <Card className="w-full max-w-md text-center">
                    <CardHeader>
                        <div className="flex justify-center mb-4">
                            <div className="rounded-full bg-primary/10 p-3">
                                <CheckCircle2 className="h-10 w-10 text-primary" />
                            </div>
                        </div>
                        <CardTitle className="text-2xl">Vérifiez vos e-mails</CardTitle>
                        <CardDescription className="text-base mt-2">
                            Si un compte est associé à l'adresse <strong>{form.getValues('email')}</strong>, vous recevrez un lien pour réinitialiser votre mot de passe.
                        </CardDescription>
                    </CardHeader>
                    <CardFooter>
                        <Button asChild variant="outline" className="w-full">
                            <Link href="/login" className="flex items-center gap-2">
                                <ArrowLeft className="h-4 w-4" /> Retour à la connexion
                            </Link>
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
                    <p className="mt-2 text-muted-foreground">Récupération de compte</p>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Mot de passe oublié ?</CardTitle>
                        <CardDescription>Entrez votre adresse e-mail pour recevoir un lien de réinitialisation.</CardDescription>
                    </CardHeader>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="email">Email professionnel</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder="nom@ecole.com"
                                    disabled={isLoading}
                                    {...form.register("email")}
                                />
                                {form.formState.errors.email && (
                                    <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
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
                                {isLoading ? "Envoi en cours..." : "Envoyer le lien"}
                            </Button>
                            <Button asChild variant="ghost" className="w-full">
                                <Link href="/login" className="flex items-center gap-2">
                                    <ArrowLeft className="h-4 w-4" /> Retour à la connexion
                                </Link>
                            </Button>
                        </CardFooter>
                    </form>
                </Card>
            </div>
        </div>
    );
}

