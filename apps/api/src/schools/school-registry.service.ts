import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SchoolRegistryService {
  constructor(private readonly prisma: PrismaService) {}

  async getJson<T>(key: string, fallback: T): Promise<T> {
    const setting = await this.prisma.findPlatformSetting(key);

    if (!setting?.value) {
      return fallback;
    }

    try {
      return JSON.parse(setting.value) as T;
    } catch {
      return fallback;
    }
  }

  async setJson(
    key: string,
    value: unknown,
    description?: string,
  ): Promise<void> {
    await this.prisma.upsertPlatformSetting(
      key,
      JSON.stringify(value),
      description,
    );
  }

  async remove(key: string): Promise<void> {
    await this.prisma.deletePlatformSetting(key);
  }
}
