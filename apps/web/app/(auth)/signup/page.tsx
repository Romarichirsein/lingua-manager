"use client";

import React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api, { getApiErrorMessage } from "@/lib/api";

const signupSchema = z
  .object({
    schoolName: z.string().min(2, "Le nom de l'ecole est requis"),
    city: z.string().optional(),
    country: z.string().optional(),
    firstName: z.string().min(2, "Le prenom est requis"),
    lastName: z.string().min(2, "Le nom est requis"),
    email: z.string().email("Email invalide"),
    phone: z.string().optional(),
    password: z.string().min(6, "Le mot de passe doit faire au moins 6 caracteres"),
    confirmPassword: z.string(),
    acceptedTerms: z.boolean().refine((value) => value === true, {
      message: "Vous devez accepter les conditions d'utilisation",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<{
    email: string;
    verificationUrl?: string | null;
  } | null>(null);

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema as any),
    defaultValues: {
      schoolName: "",
      city: "Yaounde",
      country: "Cameroun",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      acceptedTerms: false,
    },
  });

  const onSubmit = async (data: SignupFormValues) => {
    setError(null);
    try {
      const response = await api.post("/auth/signup", data);
      setSuccess({
        email: data.email,
        verificationUrl: response.data?.verificationUrl || null,
      });
      toast.success("Compte cree. Verifiez maintenant l'email de l'ecole.");
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Une erreur est survenue lors de l'inscription."),
      );
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <h1 className="text-4xl font-heading font-bold text-foreground">
              LinguaManager
            </h1>
            <p className="mt-2 text-muted-foreground">
              Activation de votre espace ecole.
            </p>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Email de verification pret</CardTitle>
              <CardDescription>
                Le compte de{" "}
                <span className="font-semibold text-foreground">{success.email}</span>{" "}
                a ete cree. Vous devez verifier l'email avant la premiere connexion.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                En environnement local, le lien de verification est expose
                directement pour terminer le flux.
              </p>
              {success.verificationUrl ? (
                <Button asChild className="w-full">
                  <a href={success.verificationUrl}>Verifier l'email maintenant</a>
                </Button>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-700">
                  Le lien n'a pas ete retourne par l'API. Consulte les logs API
                  pour recuperer le token.
                </div>
              )}
            </CardContent>
            <CardFooter className="flex flex-col gap-4">
              <Button variant="outline" asChild className="w-full">
                <Link href="/login">Retour a la connexion</Link>
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-heading font-bold text-foreground">
            LinguaManager
          </h1>
          <p className="mt-2 text-muted-foreground">
            Rejoignez la gestion digitale de votre ecole.
          </p>
        </div>
        <form onSubmit={form.handleSubmit(onSubmit)} className="w-full">
          <Card>
            <CardHeader>
              <CardTitle>Creation d'etablissement</CardTitle>
              <CardDescription>
                Inscrivez votre ecole et activez votre espace.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="schoolName">Nom de l'ecole</Label>
                <Input
                  id="schoolName"
                  placeholder="ex: Lingua Academy"
                  {...form.register("schoolName")}
                />
                {form.formState.errors.schoolName && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.schoolName.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="city">Ville</Label>
                  <Input id="city" placeholder="Yaounde" {...form.register("city")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">Pays</Label>
                  <Input
                    id="country"
                    placeholder="Cameroun"
                    {...form.register("country")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">Prenom</Label>
                  <Input id="firstName" placeholder="Jean" {...form.register("firstName")} />
                  {form.formState.errors.firstName && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.firstName.message}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Nom</Label>
                  <Input id="lastName" placeholder="Dupont" {...form.register("lastName")} />
                  {form.formState.errors.lastName && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.lastName.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email professionnel</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="admin@ecole.com"
                  {...form.register("email")}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Telephone</Label>
                <Input
                  id="phone"
                  placeholder="+237 677 123 456"
                  {...form.register("phone")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Mot de passe</Label>
                <Input id="password" type="password" {...form.register("password")} />
                {form.formState.errors.password && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  {...form.register("confirmPassword")}
                />
                {form.formState.errors.confirmPassword && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <input
                  id="terms"
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                  checked={form.watch("acceptedTerms")}
                  onChange={(event) =>
                    form.setValue("acceptedTerms", event.target.checked, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                />
                <label
                  htmlFor="terms"
                  className="text-xs leading-none text-muted-foreground"
                >
                  J'accepte les{" "}
                  <Link href="/terms" className="text-primary hover:underline">
                    conditions d'utilisation
                  </Link>
                </label>
              </div>
              {form.formState.errors.acceptedTerms && (
                <p className="text-[10px] italic text-destructive">
                  {form.formState.errors.acceptedTerms.message}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex flex-col gap-4">
              {error && (
                <p className="w-full rounded bg-destructive/10 p-2 text-center text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                className="h-11 w-full cursor-pointer text-md font-heading font-semibold"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? "Creation..." : "S'inscrire"}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Vous avez deja un compte ?{" "}
                <Link href="/login" className="font-bold text-primary hover:underline">
                  Se connecter
                </Link>
              </p>
            </CardFooter>
          </Card>
        </form>
      </div>
    </div>
  );
}
