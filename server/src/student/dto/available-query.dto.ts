import { IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class AvailableQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  semesterId?: number;
}
