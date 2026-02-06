import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create admin user
  const adminPassword = await argon2.hash('Admin123!');
  const admin = await prisma.user.upsert({
    where: { email: 'admin@p2p.local' },
    update: {},
    create: {
      email: 'admin@p2p.local',
      passwordHash: adminPassword,
      firstName: 'Admin',
      lastName: 'User',
      role: UserRole.ADMIN,
    },
  });
  console.log(`Admin user: ${admin.email}`);

  // Create approver user
  const approverPassword = await argon2.hash('Approver123!');
  const approver = await prisma.user.upsert({
    where: { email: 'approver@p2p.local' },
    update: {},
    create: {
      email: 'approver@p2p.local',
      passwordHash: approverPassword,
      firstName: 'Max',
      lastName: 'Mustermann',
      role: UserRole.APPROVER,
    },
  });
  console.log(`Approver user: ${approver.email}`);

  // Create clerk user
  const clerkPassword = await argon2.hash('Clerk123!');
  const clerk = await prisma.user.upsert({
    where: { email: 'clerk@p2p.local' },
    update: {},
    create: {
      email: 'clerk@p2p.local',
      passwordHash: clerkPassword,
      firstName: 'Erika',
      lastName: 'Musterfrau',
      role: UserRole.CLERK,
    },
  });
  console.log(`Clerk user: ${clerk.email}`);

  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
