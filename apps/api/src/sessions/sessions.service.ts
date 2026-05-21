import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';

@Injectable()
export class SessionsService {
  constructor(private prisma: PrismaService) {}

  async create(createSessionDto: CreateSessionDto, schoolId: string) {
    return this.prisma.session.create({
      data: {
        ...createSessionDto,
        schoolId,
        startDate: new Date(createSessionDto.startDate),
        endDate: new Date(createSessionDto.endDate),
      },
    });
  }

  async findAll(schoolId: string) {
    return this.prisma.session.findMany({
      where: { schoolId },
      orderBy: { startDate: 'desc' },
      include: {
        _count: {
          select: { enrollments: true },
        },
      },
    });
  }

  async findOne(id: string, schoolId: string) {
    const session = await this.prisma.session.findUnique({
      where: { id },
      include: {
        enrollments: {
          include: {
            student: true,
          },
        },
      },
    });

    if (!session) throw new NotFoundException('Session non trouvée');
    if (session.schoolId !== schoolId)
      throw new ForbiddenException('Accès refusé');

    return session;
  }

  async update(
    id: string,
    updateSessionDto: UpdateSessionDto,
    schoolId: string,
  ) {
    await this.findOne(id, schoolId);

    const data: any = { ...updateSessionDto };
    if (updateSessionDto.startDate) data.startDate = new Date(updateSessionDto.startDate);
    if (updateSessionDto.endDate) data.endDate = new Date(updateSessionDto.endDate);

    return this.prisma.session.update({
      where: { id },
      data,
    });
  }

  async remove(id: string, schoolId: string) {
    const session = await this.findOne(id, schoolId);
    
    // Check if session has enrollments
    const enrollCount = await this.prisma.enrollment.count({
      where: { sessionId: id },
    });
    
    if (enrollCount > 0) {
      throw new ForbiddenException('Impossible de supprimer une session avec des inscriptions actives');
    }

    return this.prisma.session.delete({
      where: { id },
    });
  }
}
