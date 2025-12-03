import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { AvailableQueryDto } from './dto/available-query.dto';
import { StudentService } from './student.service';

@Controller('student')
export class StudentController {
  constructor(private studentService: StudentService) {}

  @Get('courses/:studentId')
  async getAvailableCourses(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Query() query: AvailableQueryDto,
  ) {
    const semesterId = query.semesterId ?? 1;
    const available = await this.studentService.getAvailableCourses(
      studentId,
      semesterId,
    );
    return { success: true, data: available };
  }

  @Get('progress/:studentId')
  async getAcademicProgress(
    @Param('studentId', ParseIntPipe) studentId: number,
  ) {
    const progress = await this.studentService.getAcademicProgress(studentId);
    return { success: true, data: progress };
  }
}
