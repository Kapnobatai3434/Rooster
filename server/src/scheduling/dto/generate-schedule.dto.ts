import { IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class GenerateScheduleDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  semesterId!: number;
}
