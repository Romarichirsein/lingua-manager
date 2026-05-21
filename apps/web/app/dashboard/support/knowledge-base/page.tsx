"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/hooks/use-auth-store";
import api from "@/lib/api";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BookOpen, Eye, Plus, Search, Sparkles } from "lucide-react";

type Role = "SUPER_ADMIN" | "SCHOOL_ADMIN" | "SECRETARY" | "READER";
type ArticleStatus = "DRAFT" | "PUBLISHED";

type Article = {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  status: ArticleStatus;
  featured: boolean;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  createdByEmail: string | null;
  updatedByEmail: string | null;
  viewCount: number;
};

type ArticleListResponse = {
  items: Article[];
  categories: string[];
  stats: {
    total: number;
    published: number;
    drafts: number;
    featured: number;
    views: number;
  };
};

type PublicArticleResponse = {
  article: Article;
  related: Article[];
};

const emptyEditor = {
  title: "",
  category: "General",
  summary: "",
  content: "",
  status: "DRAFT" as ArticleStatus,
  featured: false,
  tagsText: "",
};

export default function KnowledgeBasePage() {
  const user = useAuthStore((state) => state.user);
  const role = (user?.role || "READER") as Role;
  const isSuperAdmin = role === "SUPER_ADMIN";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [response, setResponse] = useState<ArticleListResponse | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [selectedRelated, setSelectedRelated] = useState<Article[]>([]);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [editor, setEditor] = useState(emptyEditor);

  const endpoint = isSuperAdmin
    ? "/admin/support/knowledge-base"
    : "/support/my-school/knowledge-base";

  const fetchArticles = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (category !== "all") params.set("category", category);
      if (featuredOnly) params.set("featured", "true");
      if (isSuperAdmin && status !== "all") params.set("status", status);
      const url = params.toString() ? `${endpoint}?${params.toString()}` : endpoint;
      const res = await api.get(url);
      setResponse(res.data);
    } catch {
      toast.error("Impossible de charger la base de connaissances.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchArticles();
  }, [isSuperAdmin]);

  const openArticle = async (article: Article) => {
    if (isSuperAdmin) {
      setSelectedArticle(article);
      setSelectedRelated([]);
      return;
    }

    try {
      const res = await api.get(`/support/my-school/knowledge-base/${article.id}`);
      setSelectedArticle(res.data.article);
      setSelectedRelated(Array.isArray(res.data.related) ? res.data.related : []);
      fetchArticles();
    } catch {
      toast.error("Impossible d'ouvrir cet article.");
    }
  };

  const openEditorForCreate = () => {
    setEditingArticleId(null);
    setEditor(emptyEditor);
    setIsEditorOpen(true);
  };

  const openEditorForEdit = (article: Article) => {
    setEditingArticleId(article.id);
    setEditor({
      title: article.title,
      category: article.category,
      summary: article.summary || "",
      content: article.content,
      status: article.status,
      featured: article.featured,
      tagsText: (article.tags || []).join(", "),
    });
    setIsEditorOpen(true);
  };

  const saveArticle = async () => {
    if (!editor.title.trim() || !editor.category.trim() || !editor.content.trim()) {
      toast.error("Titre, categorie et contenu sont obligatoires.");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        title: editor.title.trim(),
        category: editor.category.trim(),
        summary: editor.summary.trim(),
        content: editor.content.trim(),
        status: editor.status,
        featured: editor.featured,
        tags: editor.tagsText
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      };

      if (editingArticleId) {
        await api.patch(`/admin/support/knowledge-base/${editingArticleId}`, payload);
        toast.success("Article mis a jour.");
      } else {
        await api.post("/admin/support/knowledge-base", payload);
        toast.success("Article cree.");
      }

      setIsEditorOpen(false);
      setEditingArticleId(null);
      setEditor(emptyEditor);
      fetchArticles();
    } catch {
      toast.error("Impossible d'enregistrer l'article.");
    } finally {
      setSaving(false);
    }
  };

  const stats = response?.stats;
  const items = response?.items || [];
  const categories = response?.categories || [];

  const featuredArticles = useMemo(
    () => items.filter((item) => item.featured).slice(0, 3),
    [items],
  );

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <BookOpen className="text-indigo-600" />
            Base de connaissances
          </h1>
          <p className="text-slate-500">
            {isSuperAdmin
              ? "Creez, publiez et maintenez les articles d'aide consultables par les ecoles."
              : "Retrouvez les procedures et reponses utiles pour votre ecole."}
          </p>
        </div>
        {isSuperAdmin ? (
          <Dialog open={isEditorOpen} onOpenChange={setIsEditorOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700" onClick={openEditorForCreate}>
                <Plus size={16} />
                Nouvel article
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>{editingArticleId ? "Modifier l'article" : "Creer un article"}</DialogTitle>
                <DialogDescription>
                  Renseignez un contenu clair et directement reutilisable par les ecoles.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Titre</Label>
                    <Input value={editor.title} onChange={(e) => setEditor((prev) => ({ ...prev, title: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Categorie</Label>
                    <Input value={editor.category} onChange={(e) => setEditor((prev) => ({ ...prev, category: e.target.value }))} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Resume</Label>
                  <Textarea rows={3} value={editor.summary} onChange={(e) => setEditor((prev) => ({ ...prev, summary: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label>Contenu</Label>
                  <Textarea rows={12} value={editor.content} onChange={(e) => setEditor((prev) => ({ ...prev, content: e.target.value }))} />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Tags</Label>
                    <Input
                      placeholder="import, excel, eleves"
                      value={editor.tagsText}
                      onChange={(e) => setEditor((prev) => ({ ...prev, tagsText: e.target.value }))}
                    />
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Statut</Label>
                      <select
                        className="h-10 w-full rounded-md border px-2 text-sm"
                        value={editor.status}
                        onChange={(e) => setEditor((prev) => ({ ...prev, status: e.target.value as ArticleStatus }))}
                      >
                        <option value="DRAFT">Brouillon</option>
                        <option value="PUBLISHED">Publie</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 text-sm text-slate-600">
                        <input
                          type="checkbox"
                          checked={editor.featured}
                          onChange={(e) => setEditor((prev) => ({ ...prev, featured: e.target.checked }))}
                        />
                        Mettre en avant
                      </label>
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsEditorOpen(false)}>
                  Annuler
                </Button>
                <Button onClick={saveArticle} disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">
                  {saving ? "Enregistrement..." : "Enregistrer"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Articles</p><p className="text-2xl font-black">{stats?.total || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Publies</p><p className="text-2xl font-black text-emerald-600">{stats?.published || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">{isSuperAdmin ? "Brouillons" : "Mis en avant"}</p><p className="text-2xl font-black text-amber-600">{isSuperAdmin ? (stats?.drafts || 0) : featuredArticles.length}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Vues</p><p className="text-2xl font-black text-indigo-600">{stats?.views || 0}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filtres</CardTitle>
          <CardDescription>
            Recherchez par titre, categorie, resume ou contenu.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un article..." />
          </div>
          <select className="h-10 rounded-md border px-2 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">Toutes categories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          {isSuperAdmin ? (
            <select className="h-10 rounded-md border px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">Tous statuts</option>
              <option value="PUBLISHED">Publie</option>
              <option value="DRAFT">Brouillon</option>
            </select>
          ) : (
            <label className="flex items-center gap-2 rounded-md border px-3 text-sm text-slate-600">
              <input type="checkbox" checked={featuredOnly} onChange={(e) => setFeaturedOnly(e.target.checked)} />
              Mis en avant uniquement
            </label>
          )}
          {isSuperAdmin ? (
            <label className="flex items-center gap-2 rounded-md border px-3 text-sm text-slate-600">
              <input type="checkbox" checked={featuredOnly} onChange={(e) => setFeaturedOnly(e.target.checked)} />
              Mis en avant
            </label>
          ) : null}
          <Button variant="outline" onClick={fetchArticles}>Appliquer</Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.2fr,0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle>Articles</CardTitle>
            <CardDescription>
              {isSuperAdmin ? "Gestion des contenus d'aide." : "Articles actuellement disponibles pour votre ecole."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="py-10 text-center text-sm italic text-slate-400">Chargement...</p>
            ) : items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                Aucun article ne correspond a ce filtre.
              </div>
            ) : items.map((article) => (
              <div key={article.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{article.title}</span>
                      <Badge variant="outline">{article.category}</Badge>
                      {article.featured ? (
                        <Badge className="border-0 bg-indigo-100 text-indigo-700"><Sparkles className="mr-1 h-3 w-3" /> Mis en avant</Badge>
                      ) : null}
                      {isSuperAdmin ? (
                        <Badge className={article.status === "PUBLISHED" ? "border-0 bg-emerald-100 text-emerald-700" : "border-0 bg-amber-100 text-amber-700"}>
                          {article.status}
                        </Badge>
                      ) : null}
                    </div>
                    {article.summary ? (
                      <p className="text-sm text-slate-600">{article.summary}</p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>Maj {new Date(article.updatedAt).toLocaleString("fr-FR")}</span>
                      <span className="flex items-center gap-1"><Eye className="h-3 w-3" /> {article.viewCount}</span>
                      {article.tags?.length ? (
                        <span>{article.tags.join(" • ")}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => openArticle(article)}>Ouvrir</Button>
                    {isSuperAdmin ? (
                      <Button variant="outline" size="sm" onClick={() => openEditorForEdit(article)}>Modifier</Button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{isSuperAdmin ? "Contenus mis en avant" : "Articles vedettes"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {featuredArticles.length === 0 ? (
                <p className="text-sm text-slate-500">Aucun article mis en avant.</p>
              ) : featuredArticles.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => openArticle(article)}
                  className="w-full rounded-2xl border border-slate-200 p-4 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50"
                >
                  <div className="font-semibold text-slate-900">{article.title}</div>
                  <div className="mt-1 text-sm text-slate-600">{article.summary || article.category}</div>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{selectedArticle ? "Lecture" : "Apercu"}</CardTitle>
              <CardDescription>
                {selectedArticle ? selectedArticle.category : "Selectionnez un article pour le consulter."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!selectedArticle ? (
                <p className="text-sm text-slate-500">Aucun article selectionne.</p>
              ) : (
                <>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">{selectedArticle.title}</h3>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>Maj {new Date(selectedArticle.updatedAt).toLocaleString("fr-FR")}</span>
                      <span className="flex items-center gap-1"><Eye className="h-3 w-3" /> {selectedArticle.viewCount}</span>
                    </div>
                  </div>
                  {selectedArticle.summary ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                      {selectedArticle.summary}
                    </div>
                  ) : null}
                  <div className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {selectedArticle.content}
                  </div>
                  {!isSuperAdmin && selectedRelated.length > 0 ? (
                    <div className="space-y-2 border-t pt-4">
                      <div className="text-sm font-semibold text-slate-900">Articles lies</div>
                      {selectedRelated.map((article) => (
                        <button
                          key={article.id}
                          type="button"
                          onClick={() => openArticle(article)}
                          className="block w-full rounded-xl border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50"
                        >
                          {article.title}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
