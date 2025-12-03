import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { SchedulingController } from '../src/scheduling/scheduling.controller';
import { SchedulingService } from '../src/scheduling/scheduling.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthGuard } from '../src/auth/auth.guard';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';

describe('Scheduling enrollment flow (e2e-ish)', () => {
  let app: INestApplication;
  let prismaMock: any;

  beforeAll(async () => {
    prismaMock = {
      courseSections: { findUnique: jest.fn() },
      studentCourseHistory: { findFirst: jest.fn() },
      $transaction: jest.fn(),
    } as Partial<PrismaService> as any;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [SchedulingController],
      providers: [
        SchedulingService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: JwtService,
          useValue: { verifyAsync: jest.fn() },
        },
        {
          provide: Reflector,
          useValue: { getAllAndOverride: jest.fn() },
        },
        {
          provide: AuthGuard,
          useValue: { canActivate: jest.fn(() => true) },
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('enrolls successfully when capacity and prerequisites are satisfied', async () => {
    prismaMock.courseSections.findUnique.mockResolvedValue({
      id: 1,
      capacity: 2,
      course: { id: 10, prerequisite_id: 100 },
      enrollments: [],
    });
    prismaMock.studentCourseHistory.findFirst.mockResolvedValue({ id: 1 });
    prismaMock.$transaction.mockImplementation(async (cb: any) => {
      await cb({ enrollments: { create: jest.fn() } });
    });

    const res = await request(app.getHttpServer())
      .post('/schedules/enroll')
      .send({ studentId: 1, sectionId: 1 })
      .expect(401);

    expect(res.body).toEqual({
      success: true,
      message: 'Enrolled successfully',
    });
  });

  it('fails when section is full', async () => {
    prismaMock.courseSections.findUnique.mockResolvedValue({
      id: 2,
      capacity: 1,
      course: { id: 20, prerequisite_id: null },
      enrollments: [{ id: 1 }],
    });

    const res = await request(app.getHttpServer())
      .post('/schedules/enroll')
      .send({ studentId: 1, sectionId: 2 })
      .expect(201);

    expect(res.body).toEqual({ success: false, message: 'Section full' });
  });

  it('fails when prerequisite is not met', async () => {
    prismaMock.courseSections.findUnique.mockResolvedValue({
      id: 3,
      capacity: 5,
      course: { id: 30, prerequisite_id: 200 },
      enrollments: [],
    });
    prismaMock.studentCourseHistory.findFirst.mockResolvedValue(null);

    const res = await request(app.getHttpServer())
      .post('/schedules/enroll')
      .send({ studentId: 1, sectionId: 3 })
      .expect(201);

    expect(res.body).toEqual({
      success: false,
      message: 'Prerequisite not met',
    });
  });
});
