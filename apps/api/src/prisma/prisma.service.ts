import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as path from 'path';

type PlatformSettingRecord = {
  key: string;
  value: string;
  description?: string | null;
};

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy {
  private platformSettingsAvailable: boolean | null = null;
  private readonly platformSettingsFallbackPath = path.join(
    process.cwd(),
    'runtime',
    'platform-settings.local.json',
  );

  constructor(private configService: ConfigService) {
    const connectionString = configService.get<string>('DATABASE_URL');
    const pool = new Pool({
      connectionString,
      ssl: connectionString?.includes('neon.tech')
        ? { rejectUnauthorized: false }
        : undefined,
    });
    const adapter = new PrismaPg(pool);

    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  isMissingTableError(error: any) {
    const message = String(error?.message || '');
    return error?.code === 'P2021' || message.includes('does not exist');
  }

  private async readPlatformSettingsFallbackStore() {
    try {
      const raw = await fs.readFile(this.platformSettingsFallbackPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, PlatformSettingRecord>;
      }
    } catch {
      // ignore
    }

    return {} as Record<string, PlatformSettingRecord>;
  }

  private async writePlatformSettingsFallbackStore(
    store: Record<string, PlatformSettingRecord>,
  ) {
    await fs.mkdir(path.dirname(this.platformSettingsFallbackPath), {
      recursive: true,
    });
    await fs.writeFile(
      this.platformSettingsFallbackPath,
      JSON.stringify(store, null, 2),
      'utf8',
    );
  }

  async hasPlatformSettingsTable(forceRefresh = false): Promise<boolean> {
    if (
      !forceRefresh &&
      typeof this.platformSettingsAvailable === 'boolean'
    ) {
      return this.platformSettingsAvailable;
    }

    try {
      await (this.platformSettings as any).findFirst({
        select: { id: true },
      });
      this.platformSettingsAvailable = true;
      return true;
    } catch (error) {
      this.platformSettingsAvailable = false;
      return false;
    }
  }

  async listPlatformSettings(): Promise<PlatformSettingRecord[]> {
    if (await this.hasPlatformSettingsTable()) {
      try {
        return await (this.platformSettings as any).findMany({
          orderBy: { key: 'asc' },
        });
      } catch (error) {
        if (!this.isMissingTableError(error)) {
          throw error;
        }
        this.platformSettingsAvailable = false;
      }
    }

    const fallback = await this.readPlatformSettingsFallbackStore();
    return Object.values(fallback).sort((a, b) => a.key.localeCompare(b.key));
  }

  async findPlatformSetting(key: string): Promise<PlatformSettingRecord | null> {
    if (await this.hasPlatformSettingsTable()) {
      try {
        return await (this.platformSettings as any).findUnique({
          where: { key },
        });
      } catch (error) {
        if (!this.isMissingTableError(error)) {
          throw error;
        }
        this.platformSettingsAvailable = false;
      }
    }

    const fallback = await this.readPlatformSettingsFallbackStore();
    return fallback[key] || null;
  }

  async findPlatformSettingsMap(keys: string[]) {
    const rows = await Promise.all(
      keys.map((key) => this.findPlatformSetting(key)),
    );

    return keys.reduce<Record<string, string | undefined>>((acc, key, index) => {
      acc[key] = rows[index]?.value;
      return acc;
    }, {});
  }

  async upsertPlatformSetting(
    key: string,
    value: string,
    description?: string | null,
  ): Promise<PlatformSettingRecord> {
    if (await this.hasPlatformSettingsTable()) {
      try {
        return await (this.platformSettings as any).upsert({
          where: { key },
          update: {
            value,
            ...(description !== undefined ? { description } : {}),
          },
          create: {
            key,
            value,
            description: description ?? null,
          },
        });
      } catch (error) {
        if (!this.isMissingTableError(error)) {
          throw error;
        }
        this.platformSettingsAvailable = false;
      }
    }

    const fallback = await this.readPlatformSettingsFallbackStore();
    const existing = fallback[key];
    const next: PlatformSettingRecord = {
      key,
      value,
      description:
        description !== undefined ? description : existing?.description ?? null,
    };
    fallback[key] = next;
    await this.writePlatformSettingsFallbackStore(fallback);
    return next;
  }

  async deletePlatformSetting(key: string): Promise<void> {
    if (await this.hasPlatformSettingsTable()) {
      try {
        await (this.platformSettings as any).deleteMany({
          where: { key },
        });
        return;
      } catch (error) {
        if (!this.isMissingTableError(error)) {
          throw error;
        }
        this.platformSettingsAvailable = false;
      }
    }

    const fallback = await this.readPlatformSettingsFallbackStore();
    if (fallback[key]) {
      delete fallback[key];
      await this.writePlatformSettingsFallbackStore(fallback);
    }
  }
}
