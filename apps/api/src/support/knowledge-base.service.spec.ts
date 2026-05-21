import { KnowledgeBaseService } from './knowledge-base.service';

describe('KnowledgeBaseService', () => {
  const prismaMock = {
    findPlatformSetting: jest.fn(),
    upsertPlatformSetting: jest.fn(),
  } as any;

  const auditServiceMock = {
    createLog: jest.fn(),
  } as any;

  let service: KnowledgeBaseService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new KnowledgeBaseService(prismaMock, auditServiceMock);
  });

  it('creates and lists knowledge base articles', async () => {
    let storeValue = '';

    prismaMock.findPlatformSetting.mockImplementation(async () =>
      storeValue
        ? {
            key: 'support_knowledge_base_v1',
            value: storeValue,
          }
        : null,
    );

    prismaMock.upsertPlatformSetting.mockImplementation(
      async (_key: string, value: string) => {
        storeValue = value;
        return { key: 'support_knowledge_base_v1', value };
      },
    );

    const created = await service.createArticle(
      {
        title: 'Importer les eleves depuis Excel',
        category: 'Gestion Eleves',
        summary: 'Procedure rapide',
        content: 'Etape 1. Preparer votre fichier.',
        status: 'PUBLISHED',
        featured: true,
        tags: ['excel', 'import'],
      },
      {
        sub: 'sa-1',
        email: 'admin@lingua.com',
      },
    );

    expect(created.status).toBe('PUBLISHED');
    expect(created.slug).toContain('importer-les-eleves');

    const adminList = await service.listAdminArticles();
    expect(adminList.items).toHaveLength(1);
    expect(adminList.stats.published).toBe(1);

    const schoolList = await service.listPublishedArticles({ search: 'excel' });
    expect(schoolList.items).toHaveLength(1);
    expect(schoolList.items[0].id).toBe(created.id);
  });

  it('increments views on published article read', async () => {
    const article = {
      id: 'article-1',
      slug: 'faq-import',
      title: 'FAQ import',
      category: 'FAQ',
      summary: 'Resume',
      content: 'Contenu',
      status: 'PUBLISHED',
      featured: false,
      tags: ['faq'],
      createdAt: '2026-03-17T00:00:00.000Z',
      updatedAt: '2026-03-17T00:00:00.000Z',
      publishedAt: '2026-03-17T00:00:00.000Z',
      createdById: 'sa-1',
      createdByEmail: 'admin@lingua.com',
      updatedById: 'sa-1',
      updatedByEmail: 'admin@lingua.com',
      viewCount: 2,
    };

    prismaMock.findPlatformSetting.mockResolvedValue({
      key: 'support_knowledge_base_v1',
      value: JSON.stringify({ articles: [article] }),
    });
    prismaMock.upsertPlatformSetting.mockResolvedValue({
      key: 'support_knowledge_base_v1',
      value: '',
    });

    const result = await service.getPublishedArticleById('article-1');
    expect(result.article.viewCount).toBe(3);
    expect(prismaMock.upsertPlatformSetting).toHaveBeenCalled();
  });
});
