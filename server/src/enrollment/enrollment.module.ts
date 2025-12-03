import { Module } from '@nestjs/common';
import { EnrollmentService } from './enrollment.service';
import { EnrollmentController } from './enrollment.controller';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [SchedulingModule, PrismaModule],
  controllers: [EnrollmentController],
  providers: [EnrollmentService],
})
export class EnrollmentModule {}
