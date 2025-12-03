import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaClient } from './generated/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const url = process.env.DATABASE_URL!;
const pool = new PrismaBetterSqlite3({ url });
const prisma = new PrismaClient({ adapter: pool });

async function seed() {
  const hashedAdmin = await bcrypt.hash('pass123', 10);
  const hashedTeacher = await bcrypt.hash('teacherpass', 10);
  const hashedStudent = await bcrypt.hash('studentpass', 10);

  await prisma.user.upsert({
    where: { email: 'admin@school.com' },
    update: {},
    create: {
      email: 'admin@school.com',
      password: hashedAdmin,
      role: 'ADMIN',
    },
  });

  await prisma.user.upsert({
    where: { email: 'teacher@school.com' },
    update: {},
    create: {
      email: 'teacher@school.com',
      password: hashedTeacher,
      role: 'TEACHER',
      teachersId: 1,
    },
  });

  await prisma.user.upsert({
    where: { email: 'student1@school.com' },
    update: {},
    create: {
      email: 'student1@school.com',
      password: hashedStudent,
      role: 'STUDENT',
      studentsId: 1,
    },
  });

  console.log('Seeded users');
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
