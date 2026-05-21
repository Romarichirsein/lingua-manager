import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  async getSchoolStats(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: {
        _count: {
          select: { students: true, users: true },
        },
      },
    });

    if (!school) throw new NotFoundException('School not found');

    // Revenue tracking (Last 6 months)
    const now = new Date();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const payments = await this.prisma.payment.findMany({
      where: {
        student: { schoolId },
        date: { gte: sixMonthsAgo },
        status: 'COMPLETED',
      },
      select: { amount: true, date: true },
    });

    // Group by month
    const monthlyRevenue: any[] = [];
    for (let i = 0; i < 6; i++) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthLabel = monthDate.toLocaleString('fr-FR', { month: 'short' });

      const total = payments
        .filter(
          (p) =>
            p.date.getMonth() === monthDate.getMonth() &&
            p.date.getFullYear() === monthDate.getFullYear(),
        )
        .reduce((sum, p) => sum + p.amount, 0);

      monthlyRevenue.unshift({ month: monthLabel, total });
    }

    return {
      totalStudents: school._count.students,
      totalUsers: school._count.users,
      monthlyRevenue,
    };
  }
}
