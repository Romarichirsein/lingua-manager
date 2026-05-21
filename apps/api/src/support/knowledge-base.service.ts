import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateKnowledgeBaseArticleDto } from './dto/create-knowledge-base-article.dto';
import { UpdateKnowledgeBaseArticleDto } from './dto/update-knowledge-base-article.dto';

const KNOWLEDGE_BASE_STORE_KEY = 'support_knowledge_base_v1';
const ARTICLE_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

type KnowledgeBaseArticleRecord = {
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
  createdById: string | null;
  createdByEmail: string | null;
  updatedById: string | null;
  updatedByEmail: string | null;
  viewCount: number;
};

type KnowledgeBaseStore = {
  articles: KnowledgeBaseArticleRecord[];
};

@Injectable()
export class KnowledgeBaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listAdminArticles(filters?: {
    search?: string;
    category?: string;
    status?: string;
    featured?: string;
  }) {
    const store = await this.loadStore();
    const items = this.filterArticles(store.articles, {
      ...filters,
      publishedOnly: false,
    });

    return this.buildListResponse(items, store.articles);
  }

  async listPublishedArticles(filters?: {
    search?: string;
    category?: string;
    featured?: string;
    limit?: string | number;
  }) {
    const store = await this.loadStore();
    let items = this.filterArticles(store.articles, {
      ...filters,
      publishedOnly: true,
    });

    const limit = Number(filters?.limit || 0);
    if (Number.isFinite(limit) && limit > 0) {
      items = items.slice(0, limit);
    }

    return this.buildListResponse(items, store.articles.filter((item) => item.status === 'PUBLISHED'));
  }

  async getAdminArticleById(id: string) {
    const article = await this.findArticle(id);
    return article;
  }

  async getPublishedArticleById(id: string) {
    const store = await this.loadStore();
    const index = store.articles.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new NotFoundException('Article introuvable');
    }

    const current = store.articles[index];
    if (current.status !== 'PUBLISHED') {
      throw new NotFoundException('Article introuvable');
    }

    const updated: KnowledgeBaseArticleRecord = {
      ...current,
      viewCount: (current.viewCount || 0) + 1,
    };
    store.articles[index] = updated;
    await this.saveStore(store);

    return {
      article: updated,
      related: this.getRelatedArticles(store.articles, updated),
    };
  }

  async createArticle(dto: CreateKnowledgeBaseArticleDto, actor: any) {
    const store = await this.loadStore();
    const now = new Date().toISOString();
    const status = this.normalizeStatus(dto.status);
    const title = dto.title.trim();
    const record: KnowledgeBaseArticleRecord = {
      id: randomUUID(),
      slug: this.createSlug(title, store.articles),
      title,
      category: this.normalizeCategory(dto.category),
      summary: (dto.summary || '').trim(),
      content: dto.content.trim(),
      status,
      featured: dto.featured === true,
      tags: this.normalizeTags(dto.tags),
      createdAt: now,
      updatedAt: now,
      publishedAt: status === 'PUBLISHED' ? now : null,
      createdById: actor?.sub || actor?.id || null,
      createdByEmail: actor?.email || null,
      updatedById: actor?.sub || actor?.id || null,
      updatedByEmail: actor?.email || null,
      viewCount: 0,
    };

    store.articles.unshift(record);
    await this.saveStore(store);
    await this.createAudit('SUPPORT_KB_ARTICLE_CREATED', record.id, actor, {
      title: record.title,
      status: record.status,
      category: record.category,
    });
    return record;
  }

  async updateArticle(
    id: string,
    dto: UpdateKnowledgeBaseArticleDto,
    actor: any,
  ) {
    const store = await this.loadStore();
    const index = store.articles.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new NotFoundException('Article introuvable');
    }

    const current = store.articles[index];
    const nextTitle = dto.title?.trim() || current.title;
    const nextStatus = this.normalizeStatus(dto.status || current.status);
    const publishedAt =
      nextStatus === 'PUBLISHED'
        ? current.publishedAt || new Date().toISOString()
        : null;

    const updated: KnowledgeBaseArticleRecord = {
      ...current,
      title: nextTitle,
      slug:
        nextTitle !== current.title
          ? this.createSlug(nextTitle, store.articles, current.id)
          : current.slug,
      category: dto.category
        ? this.normalizeCategory(dto.category)
        : current.category,
      summary:
        dto.summary !== undefined ? (dto.summary || '').trim() : current.summary,
      content: dto.content !== undefined ? dto.content.trim() : current.content,
      status: nextStatus,
      featured:
        dto.featured !== undefined ? dto.featured === true : current.featured,
      tags: dto.tags !== undefined ? this.normalizeTags(dto.tags) : current.tags,
      publishedAt,
      updatedAt: new Date().toISOString(),
      updatedById: actor?.sub || actor?.id || null,
      updatedByEmail: actor?.email || null,
    };

    store.articles[index] = updated;
    await this.saveStore(store);
    await this.createAudit('SUPPORT_KB_ARTICLE_UPDATED', updated.id, actor, {
      title: updated.title,
      status: updated.status,
      category: updated.category,
    });
    return updated;
  }

  private async findArticle(id: string) {
    const store = await this.loadStore();
    const article = store.articles.find((item) => item.id === id);
    if (!article) {
      throw new NotFoundException('Article introuvable');
    }
    return article;
  }

  private async loadStore(): Promise<KnowledgeBaseStore> {
    const row = await this.prisma.findPlatformSetting(KNOWLEDGE_BASE_STORE_KEY);
    if (!row?.value) {
      return { articles: [] };
    }

    try {
      const parsed = JSON.parse(row.value);
      return {
        articles: Array.isArray(parsed?.articles)
          ? parsed.articles.map((item: any) => this.normalizeArticle(item))
          : [],
      };
    } catch {
      return { articles: [] };
    }
  }

  private async saveStore(store: KnowledgeBaseStore) {
    await this.prisma.upsertPlatformSetting(
      KNOWLEDGE_BASE_STORE_KEY,
      JSON.stringify(store),
      'Support knowledge base content store',
    );
  }

  private normalizeArticle(item: any): KnowledgeBaseArticleRecord {
    return {
      id: String(item?.id || randomUUID()),
      slug: String(item?.slug || this.slugify(item?.title || 'article')),
      title: String(item?.title || 'Article'),
      category: this.normalizeCategory(item?.category || 'General'),
      summary: String(item?.summary || ''),
      content: String(item?.content || ''),
      status: this.normalizeStatus(item?.status),
      featured: item?.featured === true,
      tags: this.normalizeTags(item?.tags),
      createdAt: String(item?.createdAt || new Date().toISOString()),
      updatedAt: String(item?.updatedAt || item?.createdAt || new Date().toISOString()),
      publishedAt: item?.publishedAt ? String(item.publishedAt) : null,
      createdById: item?.createdById ? String(item.createdById) : null,
      createdByEmail: item?.createdByEmail ? String(item.createdByEmail) : null,
      updatedById: item?.updatedById ? String(item.updatedById) : null,
      updatedByEmail: item?.updatedByEmail ? String(item.updatedByEmail) : null,
      viewCount: Math.max(0, Number(item?.viewCount || 0)),
    };
  }

  private filterArticles(
    articles: KnowledgeBaseArticleRecord[],
    filters?: {
      search?: string;
      category?: string;
      status?: string;
      featured?: string;
      publishedOnly?: boolean;
    },
  ) {
    const search = String(filters?.search || '')
      .trim()
      .toLowerCase();

    return articles
      .filter((article) => {
        if (filters?.publishedOnly && article.status !== 'PUBLISHED') {
          return false;
        }

        if (
          filters?.category &&
          filters.category !== 'all' &&
          article.category.toLowerCase() !== filters.category.toLowerCase()
        ) {
          return false;
        }

        if (
          filters?.status &&
          filters.status !== 'all' &&
          article.status !== this.normalizeStatus(filters.status)
        ) {
          return false;
        }

        if (filters?.featured === 'true' && !article.featured) {
          return false;
        }

        if (!search) {
          return true;
        }

        const haystack = [
          article.title,
          article.category,
          article.summary,
          article.content,
          article.tags.join(' '),
        ]
          .join(' ')
          .toLowerCase();

        return haystack.includes(search);
      })
      .sort((a, b) => {
        if (a.featured !== b.featured) {
          return a.featured ? -1 : 1;
        }
        if (a.status !== b.status) {
          return a.status === 'PUBLISHED' ? -1 : 1;
        }
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      });
  }

  private buildListResponse(
    items: KnowledgeBaseArticleRecord[],
    sourceArticles: KnowledgeBaseArticleRecord[],
  ) {
    const categories = Array.from(
      new Set(sourceArticles.map((item) => item.category).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));

    return {
      items,
      categories,
      stats: {
        total: sourceArticles.length,
        published: sourceArticles.filter((item) => item.status === 'PUBLISHED').length,
        drafts: sourceArticles.filter((item) => item.status === 'DRAFT').length,
        featured: sourceArticles.filter((item) => item.featured).length,
        views: sourceArticles.reduce((sum, item) => sum + (item.viewCount || 0), 0),
      },
    };
  }

  private getRelatedArticles(
    articles: KnowledgeBaseArticleRecord[],
    current: KnowledgeBaseArticleRecord,
  ) {
    return articles
      .filter(
        (item) =>
          item.id !== current.id &&
          item.status === 'PUBLISHED' &&
          (item.category === current.category ||
            item.tags.some((tag) => current.tags.includes(tag))),
      )
      .sort((a, b) => b.viewCount - a.viewCount)
      .slice(0, 4);
  }

  private normalizeStatus(status?: string): ArticleStatus {
    const next = String(status || 'DRAFT').trim().toUpperCase();
    return ARTICLE_STATUSES.includes(next as ArticleStatus)
      ? (next as ArticleStatus)
      : 'DRAFT';
  }

  private normalizeCategory(category?: string) {
    const value = String(category || 'General').trim();
    return value || 'General';
  }

  private normalizeTags(tags?: string[]) {
    return [...new Set((tags || [])
      .map((tag) => String(tag || '').trim())
      .filter(Boolean))];
  }

  private slugify(value: string) {
    return String(value || 'article')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'article';
  }

  private createSlug(
    title: string,
    articles: KnowledgeBaseArticleRecord[],
    currentId?: string,
  ) {
    const base = this.slugify(title);
    let slug = base;
    let index = 2;

    while (
      articles.some(
        (item) => item.slug === slug && item.id !== currentId,
      )
    ) {
      slug = `${base}-${index}`;
      index += 1;
    }

    return slug;
  }

  private async createAudit(
    action: string,
    entityId: string,
    actor: any,
    details: Record<string, unknown>,
  ) {
    await this.auditService.createLog({
      userId: actor?.sub || actor?.id || 'SYSTEM',
      userEmail: actor?.email || 'system@local',
      action,
      entityType: 'SUPPORT_KNOWLEDGE_BASE',
      entityId,
      details: JSON.stringify(details),
    });
  }
}
