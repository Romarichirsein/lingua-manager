import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { StudentsService } from './students.service';

@Processor('student-imports')
export class StudentImportProcessor extends WorkerHost {
  constructor(private readonly studentsService: StudentsService) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    if (job.name !== 'import-students-csv') {
      return null;
    }

    await job.updateProgress(10);

    const result = await this.studentsService.importCsv(
      Buffer.from(String(job.data?.csv || ''), 'utf8'),
      String(job.data?.schoolId),
      {
        duplicateMode: job.data?.duplicateMode === 'update' ? 'update' : 'skip',
      },
    );

    await job.updateProgress(100);
    return {
      ...result,
      actorId: job.data?.actorId || null,
      actorEmail: job.data?.actorEmail || null,
    };
  }
}
