import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Auth & Protection (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    prisma = app.get(PrismaService);

    // Ensure users exist (idempotent)
    const [adminHash, teacherHash, studentHash] = await Promise.all([
      bcrypt.hash('pass123', 10),
      bcrypt.hash('teacherpass', 10),
      bcrypt.hash('studentpass', 10),
    ]);

    await prisma.user.upsert({
      where: { email: 'admin@school.com' },
      update: {},
      create: { email: 'admin@school.com', password: adminHash, role: 'ADMIN' },
    });
    await prisma.user.upsert({
      where: { email: 'teacher@school.com' },
      update: {},
      create: {
        email: 'teacher@school.com',
        password: teacherHash,
        role: 'TEACHER',
      },
    });
    await prisma.user.upsert({
      where: { email: 'student1@school.com' },
      update: {},
      create: {
        email: 'student1@school.com',
        password: studentHash,
        role: 'STUDENT',
      },
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('POST /auth/login returns a token for admin', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@school.com', password: 'pass123' })
      .expect(200);
    expect(typeof res.body.access_token).toBe('string');
  });

  it('POST /auth/login returns 401 for bad password', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@school.com', password: 'wrong' })
      .expect(401);
  });

  it('GET /schedules/available/:studentId requires auth', () => {
    return request(app.getHttpServer())
      .get('/schedules/available/1?semesterId=1')
      .expect(401);
  });

  it('GET /schedules/available/:studentId returns 200 with valid token', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'student1@school.com', password: 'studentpass' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/schedules/available/1?semesterId=1')
      .set('Authorization', `Bearer ${login.body.access_token}`)
      .expect(200);
  });

  it('POST /schedules/generate rejects non-ADMIN (403)', async () => {
    // login as teacher
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'teacher@school.com', password: 'teacherpass' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/schedules/generate')
      .set('Authorization', `Bearer ${login.body.access_token}`)
      .send({ semesterId: 1 })
      .expect(403);
  });

  it('POST /schedules/generate allows ADMIN (200)', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@school.com', password: 'pass123' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/schedules/generate')
      .set('Authorization', `Bearer ${login.body.access_token}`)
      .send({ semesterId: 1 })
      .expect(200);
  });
});
