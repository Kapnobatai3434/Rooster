import { Module } from '@nestjs/common';
import { StudentService } from './student.service';
import { StudentController } from './student.controller';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [SchedulingModule, PrismaModule],
  providers: [StudentService],
  controllers: [StudentController],
  exports: [StudentService],
})
export class StudentModule {}
