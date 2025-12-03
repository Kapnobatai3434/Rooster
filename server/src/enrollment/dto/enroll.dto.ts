import { IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class EnrollDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  studentId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  sectionId!: number;
}
