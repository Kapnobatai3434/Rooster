import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SemestersService {
  constructor(private prisma: PrismaService) {}

  async getActiveSemester() {
    const semester = await this.prisma.client.semesters.findFirst({
      where: { is_active: true },
      orderBy: { id: 'asc' },
    });

    if (!semester) {
      throw new NotFoundException('No active semester found');
    }

    return semester;
  }

  async getAllSemesters() {
    return this.prisma.client.semesters.findMany({
      orderBy: [{ year: 'asc' }, { order_in_year: 'asc' }],
    });
  }
}
