"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import api, { getApiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = useMemo(() => searchParams.get("token") || "", [searchParams]);
  const setAuth = useAuthStore((state) => state.setAuth);
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error",
  );
  const [message, setMessage] = useState("Verification en cours...");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Token de verification manquant.");
      return;
    }

    let cancelled = false;
    const run = async () => {
      try {
        const response = await api.get(`/auth/verify-email?token=${encodeURIComponent(token)}`);
        if (cancelled) return;
        setAuth(response.data.user, response.data.access_token, response.data.refresh_token);
        setStatus("success");
        setMessage(response.data.message || "Email verifie avec succes.");
        setTimeout(() => {
          router.replace("/onboarding");
        }, 1200);
      } catch (error) {
        if (cancelled) return;
        setStatus("error");
        setMessage(getApiErrorMessage(error, "La verification a echoue."));
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [router, setAuth, token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>
            {status === "loading" && "Verification de votre email"}
            {status === "success" && "Email verifie"}
            {status === "error" && "Verification impossible"}
          </CardTitle>
          <CardDescription>
            {status === "success"
              ? "Votre espace ecole est active. Redirection vers l'onboarding."
              : "LinguaManager finalise l'activation de votre ecole."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            className={`rounded-xl border p-4 text-sm ${
              status === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : status === "error"
                  ? "border-destructive/20 bg-destructive/10 text-destructive"
                  : "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            {message}
          </div>
        </CardContent>
        <CardFooter className="flex justify-between gap-3">
          <Button variant="outline" asChild>
            <Link href="/login">Retour a la connexion</Link>
          </Button>
          {status === "success" && <Button onClick={() => router.replace("/onboarding")}>Continuer</Button>}
        </CardFooter>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
          <Card className="w-full max-w-lg">
            <CardHeader>
              <CardTitle>Verification de votre email</CardTitle>
              <CardDescription>Chargement du lien de verification...</CardDescription>
            </CardHeader>
          </Card>
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
