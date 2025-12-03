import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SchedulingService } from './scheduling.service';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GenerateScheduleDto } from './dto/generate-schedule.dto';

@Controller('schedules')
@UseGuards(AuthGuard)
export class SchedulingController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Post('generate')
  @Roles('ADMIN')
  async generateSchedule(@Body() dto: GenerateScheduleDto) {
    const result = await this.schedulingService.generateSchedule(
      dto.semesterId,
    );
    return { success: true, data: result };
  }

  @Get('utilization/:semesterId')
  @Roles('ADMIN')
  async getScheduleUtilization(
    @Param('semesterId', ParseIntPipe)
    semesterId: number,
  ) {
    return this.schedulingService.getSchedulesUtilization(semesterId);
  }

  @Get('details/:semesterId')
  @Roles('ADMIN')
  async getScheduleDetails(
    @Param('semesterId', ParseIntPipe)
    semesterId: number,
  ) {
    const result = await this.schedulingService.getScheduleDetails(semesterId);
    return { success: true, data: result };
  }
}
