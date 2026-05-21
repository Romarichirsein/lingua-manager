import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { createHash } from 'crypto';
import { gzipSync } from 'zlib';

@Processor('backups')
export class BackupProcessor extends WorkerHost {
  constructor(
    private prisma: PrismaService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    if (job.name !== 'platform-backup') {
      return;
    }

    const startedAt = new Date();

    await this.prisma.upsertPlatformSetting(
      'backup_last_status',
      'RUNNING',
      'Statut du dernier backup manuel',
    );

    await this.prisma.upsertPlatformSetting(
      'backup_last_started_at',
      startedAt.toISOString(),
      'Date de debut du dernier backup manuel',
    );

    try {
      const [schools, users, students, payments, transactions] =
        await Promise.all([
          this.prisma.school.findMany({
            where: { isDeleted: false },
            include: { _count: { select: { users: true, students: true } } },
          }),
          this.prisma.user.count(),
          this.prisma.student.count(),
          this.prisma.payment.count(),
          this.prisma.paymentTransaction.count(),
        ]);

      const payload = {
        generatedAt: new Date().toISOString(),
        generatedBy: job.data?.triggeredByEmail || 'system@local',
        summary: {
          schools: schools.length,
          users,
          students,
          payments,
          transactions,
        },
        schools,
      };

      const safeTs = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `platform-backup-${safeTs}.json.gz`;
      const buffer = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
      const compressed = gzipSync(buffer);
      const checksum = createHash('sha256').update(compressed).digest('hex');
      const storageKey = `platform/${safeTs.slice(0, 10)}/${fileName}`;
      const upload = await this.storage.uploadObject({
        key: storageKey,
        body: compressed,
        contentType: 'application/gzip',
        contentEncoding: 'gzip',
        metadata: {
          triggeredby: job.data?.triggeredByEmail || 'system@local',
        },
      });

      const endedAt = new Date();
      await this.prisma.upsertPlatformSetting('backup_last_status', 'SUCCESS');
      await this.prisma.upsertPlatformSetting('backup_last_file', upload.url);
      await this.prisma.upsertPlatformSetting(
        'backup_last_storage_key',
        upload.key,
      );
      await this.prisma.upsertPlatformSetting(
        'backup_last_checksum',
        checksum,
      );
      await this.prisma.upsertPlatformSetting(
        'backup_last_completed_at',
        endedAt.toISOString(),
      );

      await this.prisma.auditLog.create({
        data: {
          action: 'BACKUP_COMPLETED',
          entityType: 'SYSTEM',
          entityId: fileName,
          userId: job.data?.triggeredByUserId || 'SYSTEM',
          userEmail: job.data?.triggeredByEmail || 'system@local',
          actorType: 'SYSTEM',
          details: JSON.stringify({
            file: upload.url,
            storageKey: upload.key,
            storageProvider: upload.provider,
            checksum,
            size: compressed.byteLength,
            startedAt: startedAt.toISOString(),
            completedAt: endedAt.toISOString(),
            summary: payload.summary,
          }),
        },
      });
    } catch (error: any) {
      await this.prisma.upsertPlatformSetting('backup_last_status', 'FAILED');
      await this.prisma.upsertPlatformSetting(
        'backup_last_error',
        error?.message || 'unknown_error',
      );

      await this.prisma.auditLog.create({
        data: {
          action: 'BACKUP_FAILED',
          entityType: 'SYSTEM',
          userId: job.data?.triggeredByUserId || 'SYSTEM',
          userEmail: job.data?.triggeredByEmail || 'system@local',
          actorType: 'SYSTEM',
          details: JSON.stringify({ message: error?.message || 'unknown_error' }),
        },
      });

      throw error;
    }
  }
}
