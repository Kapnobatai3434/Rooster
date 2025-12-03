import { Body, Controller, Delete, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { EnrollDto } from './dto/enroll.dto';
import { EnrollmentService } from './enrollment.service';

@Controller('enrollment')
export class EnrollmentController {
  constructor(private readonly enrollmentService: EnrollmentService) {}

  @Post('enroll')
  @Roles('STUDENT')
  async enroll(@Body() body: EnrollDto) {
    return await this.enrollmentService.enrollStudent(
      body.studentId,
      body.sectionId,
    );
  }

  @Delete('unenroll')
  @Roles('STUDENT')
  async unenroll(@Body() body: EnrollDto) {
    return await this.enrollmentService.unenrollStudent(
      body.studentId,
      body.sectionId,
    );
  }
}
