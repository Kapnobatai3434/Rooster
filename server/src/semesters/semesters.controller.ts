import { Controller, Get } from '@nestjs/common';
import { SemestersService } from './semesters.service';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('semesters')
export class SemestersController {
  constructor(private semestersService: SemestersService) {}

  @Get('active')
  @Roles('ADMIN', 'STUDENT')
  getActiveSemester() {
    return this.semestersService.getActiveSemester();
  }

  @Get()
  @Roles('ADMIN', 'STUDENT')
  getAllSemesters() {
    return this.semestersService.getAllSemesters();
  }
}
