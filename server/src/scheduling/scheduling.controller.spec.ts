import { SchedulingController } from './scheduling.controller';
import { SchedulingService } from './scheduling.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SchedulingController', () => {
  it('should be defined', () => {
    const controller = new SchedulingController(
      new SchedulingService(new PrismaService()),
    );
    expect(controller).toBeDefined();
  });
});
