"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers3,
} from "lucide-react";
import { toast } from "sonner";

import api, { getApiErrorMessage } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type EnrollmentItem = {
  id: string;
  sessionId?: string | null;
  language: string;
  level: string;
  status: string;
  registrationDate: string;
  startDate?: string | null;
  endDate?: string | null;
  price: number;
  totalPaid: number;
  balance: number;
  student?: {
    name: string;
  };
  session?: {
    name?: string | null;
  } | null;
};

type SessionItem = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  _count?: {
    enrollments?: number;
  };
};

const WEEK_DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function sameDay(left: Date, right: Date) {
  return dateKey(left) === dateKey(right);
}

function clampToDay(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function getCalendarStart(date: Date) {
  const first = startOfMonth(date);
  const weekDayIndex = (first.getDay() + 6) % 7;
  return addDays(first, -weekDayIndex);
}

export default function EnrollmentCalendarPage() {
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDateKey, setSelectedDateKey] = useState(() => dateKey(new Date()));

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setLoading(true);
        const [enrollmentsRes, sessionsRes] = await Promise.all([
          api.get("/enrollments"),
          api.get("/sessions"),
        ]);

        if (cancelled) {
          return;
        }

        setEnrollments(Array.isArray(enrollmentsRes.data) ? enrollmentsRes.data : []);
        setSessions(Array.isArray(sessionsRes.data) ? sessionsRes.data : []);
      } catch (error) {
        if (!cancelled) {
          toast.error(getApiErrorMessage(error, "Impossible de charger le calendrier."));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  const computed = useMemo(() => {
    const sessionsMap = new Map(sessions.map((session) => [session.id, session]));
    const calendarStart = getCalendarStart(currentMonth);
    const days = Array.from({ length: 42 }).map((_, index) => addDays(calendarStart, index));
    const now = clampToDay(new Date());

    const resolveStart = (enrollment: EnrollmentItem) => {
      const session = enrollment.sessionId ? sessionsMap.get(enrollment.sessionId) : null;
      return clampToDay(
        enrollment.startDate || session?.startDate || enrollment.registrationDate,
      );
    };

    const resolveEnd = (enrollment: EnrollmentItem) => {
      const session = enrollment.sessionId ? sessionsMap.get(enrollment.sessionId) : null;
      return clampToDay(
        enrollment.endDate || session?.endDate || enrollment.startDate || enrollment.registrationDate,
      );
    };

    const dayDetails = days.map((day) => {
      const activeEnrollments = enrollments.filter((enrollment) => {
        if (enrollment.status === "ANNULE") {
          return false;
        }
        const start = resolveStart(enrollment);
        const end = resolveEnd(enrollment);
        return start <= day && end >= day;
      });

      const starts = enrollments.filter((enrollment) => sameDay(resolveStart(enrollment), day));
      const ends = enrollments.filter((enrollment) => sameDay(resolveEnd(enrollment), day));
      const dues = enrollments.filter((enrollment) => enrollment.balance > 0 && sameDay(resolveEnd(enrollment), day));

      const languages = new Map<string, number>();
      for (const enrollment of activeEnrollments) {
        languages.set(enrollment.language, (languages.get(enrollment.language) || 0) + 1);
      }

      return {
        day,
        key: dateKey(day),
        isCurrentMonth: day.getMonth() === currentMonth.getMonth(),
        isToday: sameDay(day, now),
        activeEnrollments,
        starts,
        ends,
        dues,
        languages: [...languages.entries()]
          .map(([language, count]) => ({ language, count }))
          .sort((a, b) => b.count - a.count),
      };
    });

    const selected =
      dayDetails.find((entry) => entry.key === selectedDateKey) ||
      dayDetails.find((entry) => entry.isToday) ||
      dayDetails[0];

    const monthSessions = sessions.filter((session) => {
      const start = clampToDay(session.startDate);
      const end = clampToDay(session.endDate);
      const monthStart = startOfMonth(currentMonth);
      const monthEnd = addDays(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1), -1);
      return start <= monthEnd && end >= monthStart;
    });

    return {
      days: dayDetails,
      selected,
      activeSessionsCount: monthSessions.length,
      startEventsCount: dayDetails.reduce((sum, entry) => sum + entry.starts.length, 0),
      endEventsCount: dayDetails.reduce((sum, entry) => sum + entry.ends.length, 0),
      dueEventsCount: dayDetails.reduce((sum, entry) => sum + entry.dues.length, 0),
    };
  }, [currentMonth, enrollments, selectedDateKey, sessions]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <Link
            href="/dashboard/enrollments"
            className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Retour aux inscriptions
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Calendrier des sessions
            </h1>
            <p className="mt-1 text-slate-500">
              Vue mensuelle des debuts, fins et soldes a suivre pour les inscriptions.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/dashboard/sessions">
              <Layers3 className="mr-2 h-4 w-4" />
              Sessions
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/reports/financial">
              <CalendarRange className="mr-2 h-4 w-4" />
              Rapport financier
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-24 w-full" />)
        ) : (
          <>
            <CalendarMetric
              title="Sessions actives"
              value={`${computed.activeSessionsCount}`}
              helper="Sessions presentes sur le mois affiche"
            />
            <CalendarMetric
              title="Debuts"
              value={`${computed.startEventsCount}`}
              helper="Inscriptions qui commencent sur ce mois"
            />
            <CalendarMetric
              title="Fins"
              value={`${computed.endEventsCount}`}
              helper="Inscriptions qui se terminent sur ce mois"
            />
            <CalendarMetric
              title="Soldes a suivre"
              value={`${computed.dueEventsCount}`}
              helper="Jour de fin avec solde restant a encaisser"
            />
          </>
        )}
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <CardTitle className="text-base">
              {currentMonth.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
            </CardTitle>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() =>
                  setCurrentMonth(
                    new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1),
                  )
                }
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentMonth(startOfMonth(new Date()))}
              >
                Aujourd'hui
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() =>
                  setCurrentMonth(
                    new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1),
                  )
                }
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-7 gap-2">
            {WEEK_DAYS.map((day) => (
              <div
                key={day}
                className="rounded-xl bg-slate-50 px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                {day}
              </div>
            ))}
            {loading
              ? Array.from({ length: 42 }).map((_, index) => (
                  <Skeleton key={index} className="h-28 w-full rounded-2xl" />
                ))
              : computed.days.map((entry) => (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => setSelectedDateKey(entry.key)}
                    className={[
                      "min-h-[120px] rounded-2xl border p-3 text-left transition-colors",
                      entry.isCurrentMonth
                        ? "border-slate-200 bg-white hover:border-indigo-200"
                        : "border-slate-100 bg-slate-50 text-slate-400",
                      entry.isToday ? "ring-2 ring-indigo-200" : "",
                      computed.selected?.key === entry.key ? "border-indigo-300 bg-indigo-50/40" : "",
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{entry.day.getDate()}</span>
                      {entry.isToday && (
                        <Badge className="bg-indigo-600 hover:bg-indigo-600">Jour J</Badge>
                      )}
                    </div>
                    <div className="mt-3 space-y-2">
                      {entry.languages.slice(0, 2).map((language) => (
                        <div
                          key={`${entry.key}-${language.language}`}
                          className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700"
                        >
                          {language.language} x{language.count}
                        </div>
                      ))}
                      {entry.starts.length > 0 && (
                        <div className="text-[11px] font-medium text-emerald-700">
                          Debut x{entry.starts.length}
                        </div>
                      )}
                      {entry.ends.length > 0 && (
                        <div className="text-[11px] font-medium text-blue-700">
                          Fin x{entry.ends.length}
                        </div>
                      )}
                      {entry.dues.length > 0 && (
                        <div className="text-[11px] font-medium text-amber-700">
                          Solde x{entry.dues.length}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100">
          <CardTitle className="text-base">
            Details du {computed.selected?.day.toLocaleDateString("fr-FR")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 p-6 lg:grid-cols-3">
          {loading ? (
            <>
              <Skeleton className="h-52 w-full" />
              <Skeleton className="h-52 w-full" />
              <Skeleton className="h-52 w-full" />
            </>
          ) : (
            <>
              <DetailColumn
                title="Demarrages"
                helper="Inscriptions qui commencent ce jour"
                items={computed.selected?.starts.map((enrollment) => ({
                  id: `${enrollment.id}-start`,
                  title: enrollment.student?.name || "Eleve inconnu",
                  subtitle: `${enrollment.language} ${enrollment.level}`,
                })) || []}
              />
              <DetailColumn
                title="Inscriptions actives"
                helper="Presences couvrant cette date"
                items={computed.selected?.activeEnrollments.map((enrollment) => ({
                  id: `${enrollment.id}-active`,
                  title: enrollment.student?.name || "Eleve inconnu",
                  subtitle: `${enrollment.language} ${enrollment.level} · ${enrollment.session?.name || "Session libre"}`,
                })) || []}
              />
              <DetailColumn
                title="Soldes a suivre"
                helper="Fin de parcours avec balance restante"
                items={computed.selected?.dues.map((enrollment) => ({
                  id: `${enrollment.id}-due`,
                  title: enrollment.student?.name || "Eleve inconnu",
                  subtitle: `${enrollment.balance.toLocaleString("fr-FR")} FCFA · ${enrollment.language} ${enrollment.level}`,
                })) || []}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CalendarMetric({
  title,
  value,
  helper,
}: {
  title: string;
  value: string;
  helper: string;
}) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
        <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{helper}</p>
      </CardContent>
    </Card>
  );
}

function DetailColumn({
  title,
  helper,
  items,
}: {
  title: string;
  helper: string;
  items: Array<{ id: string; title: string; subtitle: string }>;
}) {
  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center gap-2">
          <Clock3 className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">{helper}</p>
      </div>
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
          Aucun element pour cette date.
        </div>
      ) : (
        items.map((item) => (
          <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-slate-900">{item.title}</p>
            <p className="mt-1 text-sm text-slate-500">{item.subtitle}</p>
          </div>
        ))
      )}
    </div>
  );
}
