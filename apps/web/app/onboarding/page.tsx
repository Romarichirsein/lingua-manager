"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";

type SchoolProfileForm = {
  address: string;
  phone: string;
  contactEmail: string;
  website: string;
  logoUrl: string;
  city: string;
  country: string;
};

type LanguageConfig = {
  id: string;
  name: string;
  levels: string[];
  active: boolean;
};

const COMMON_LANGUAGES = [
  "Allemand",
  "Anglais",
  "Espagnol",
  "Francais",
  "Italien",
  "Russe",
  "Chinois",
  "Japonais",
  "Arabe",
  "Portugais",
];

const DEFAULT_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isAuthenticated, hasHydrated } = useAuthStore();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<SchoolProfileForm>({
    address: "",
    phone: "",
    contactEmail: "",
    website: "",
    logoUrl: "",
    city: "",
    country: "Cameroun",
  });
  const [languages, setLanguages] = useState<LanguageConfig[]>([]);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!isAuthenticated || !user) {
      router.replace("/login");
    }
  }, [hasHydrated, isAuthenticated, router, user]);

  useEffect(() => {
    if (!hasHydrated || !isAuthenticated || !user) return;

    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        const [schoolRes, configRes] = await Promise.all([
          api.get("/schools/my-school"),
          api.get("/schools/my-school/configuration"),
        ]);

        if (cancelled) return;

        setProfile({
          address: schoolRes.data?.address || "",
          phone: schoolRes.data?.phone || "",
          contactEmail: schoolRes.data?.contactEmail || user.email || "",
          website: schoolRes.data?.website || "",
          logoUrl: schoolRes.data?.logoUrl || "",
          city: schoolRes.data?.city || "",
          country: schoolRes.data?.country || "Cameroun",
        });

        setLanguages(
          (configRes.data?.languages || []).map((entry: any) => ({
            id: entry.id,
            name: entry.name,
            levels: entry.levels || DEFAULT_LEVELS,
            active: entry.active !== false,
          })),
        );

        if (configRes.data?.onboardingCompleted === true) {
          router.replace("/dashboard");
          return;
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, "Impossible de charger l'onboarding."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [hasHydrated, isAuthenticated, router, user]);

  const selectedLanguages = useMemo(
    () => languages.filter((entry) => entry.active),
    [languages],
  );

  const toggleLanguage = (name: string) => {
    setLanguages((prev) => {
      const existing = prev.find((entry) => entry.name === name);
      if (existing) {
        return prev.map((entry) =>
          entry.name === name ? { ...entry, active: !entry.active } : entry,
        );
      }

      return [
        ...prev,
        {
          id: name.toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
          name,
          levels: [...DEFAULT_LEVELS],
          active: true,
        },
      ];
    });
  };

  const completeOnboarding = async () => {
    if (!profile.address || !profile.phone || !profile.city) {
      setError("Adresse, telephone et ville sont requis.");
      setStep(1);
      return;
    }

    if (selectedLanguages.length === 0) {
      setError("Selectionnez au moins une langue enseignee.");
      setStep(2);
      return;
    }

    try {
      setSaving(true);
      setError(null);

      await api.patch("/schools/my-school", profile);
      await api.patch("/schools/my-school/configuration", {
        onboardingCompleted: true,
        languages,
      });
      await api.patch("/schools/my-school/onboarding", {
        manuallyCompleted: ["school_profile", "branding", "team", "teacher", "student", "enrollment", "payment", "document"],
      });

      router.replace("/dashboard");
    } catch (err) {
      setError(getApiErrorMessage(err, "Impossible de terminer l'onboarding."));
    } finally {
      setSaving(false);
    }
  };

  if (!hasHydrated || loading) {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center justify-center p-6">
        <Card className="w-full">
          <CardContent className="py-10 text-center text-slate-500">
            Chargement de votre configuration ecole...
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl items-center justify-center p-6">
      <Card className="w-full">
        <CardHeader className="space-y-4">
          <div>
            <CardTitle>Bienvenue sur LinguaManager</CardTitle>
            <CardDescription>
              Finalisez votre espace ecole en trois etapes rapides.
            </CardDescription>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs uppercase tracking-wide text-slate-500">
              <span>Etape {step}/3</span>
              <span>{Math.round((step / 3) * 100)}%</span>
            </div>
            <Progress value={(step / 3) * 100} />
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {error && (
            <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address">Adresse complete</Label>
                <Textarea
                  id="address"
                  value={profile.address}
                  onChange={(event) =>
                    setProfile((prev) => ({ ...prev, address: event.target.value }))
                  }
                />
              </div>
              {[
                ["phone", "Telephone ecole"],
                ["contactEmail", "Email ecole"],
                ["website", "Site web"],
                ["logoUrl", "URL logo"],
                ["city", "Ville"],
                ["country", "Pays"],
              ].map(([field, label]) => (
                <div key={field} className="space-y-2">
                  <Label htmlFor={field}>{label}</Label>
                  <Input
                    id={field}
                    value={profile[field as keyof SchoolProfileForm]}
                    onChange={(event) =>
                      setProfile((prev) => ({ ...prev, [field]: event.target.value }))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Langues enseignees</h2>
                <p className="text-sm text-slate-500">
                  Selectionnez les langues proposees par votre ecole. Les niveaux CECR standard seront actives.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {COMMON_LANGUAGES.map((language) => {
                  const selected = selectedLanguages.some((entry) => entry.name === language);
                  return (
                    <Button
                      key={language}
                      type="button"
                      variant={selected ? "default" : "outline"}
                      className={selected ? "bg-indigo-600 hover:bg-indigo-700" : ""}
                      onClick={() => toggleLanguage(language)}
                    >
                      {language}
                    </Button>
                  );
                })}
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-900">Selection actuelle</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedLanguages.length > 0 ? (
                    selectedLanguages.map((language) => (
                      <span
                        key={language.id}
                        className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm"
                      >
                        {language.name} · {language.levels.join(", ")}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-slate-500">Aucune langue selectionnee.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <h2 className="text-lg font-semibold text-slate-900">Recapitulatif</h2>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Ecole</p>
                    <p className="mt-1 text-sm font-medium text-slate-900">{profile.contactEmail || user?.email}</p>
                    <p className="text-sm text-slate-600">{profile.phone || "-"}</p>
                    <p className="text-sm text-slate-600">{profile.city}, {profile.country}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Langues</p>
                    <p className="mt-1 text-sm text-slate-900">
                      {selectedLanguages.map((entry) => entry.name).join(", ") || "Aucune"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
                <p className="font-semibold">Prochaines etapes</p>
                <ul className="mt-2 space-y-1 text-sm">
                  <li>Creer votre premier eleve</li>
                  <li>Enregistrer votre premiere inscription</li>
                  <li>Configurer vos parametres avances dans Parametres ecole</li>
                </ul>
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex items-center justify-between gap-3">
          <Button
            variant="outline"
            onClick={() => setStep((prev) => Math.max(1, prev - 1))}
            disabled={step === 1 || saving}
          >
            Precedent
          </Button>
          {step < 3 ? (
            <Button onClick={() => setStep((prev) => Math.min(3, prev + 1))}>
              Suivant
            </Button>
          ) : (
            <Button
              onClick={completeOnboarding}
              disabled={saving}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              {saving ? "Configuration..." : "Commencer a utiliser LinguaManager"}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
