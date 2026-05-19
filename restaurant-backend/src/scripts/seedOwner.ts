import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Employee } from '../models/employee.model.js';
import { hashPassword } from '../services/auth.service.js';

async function seedOwner() {
  await connectDatabase();

  const email = process.env.SEED_OWNER_EMAIL ?? 'owner@restaurant.local';
  const password = process.env.SEED_OWNER_PASSWORD ?? 'Owner@12345';
  const name = process.env.SEED_OWNER_NAME ?? 'Restaurant Owner';
  const existingOwner = await Employee.findOne({ email });

  if (existingOwner) {
    console.log('Owner already exists:', email);
    await disconnectDatabase();
    return;
  }

  await Employee.create({
    name,
    email,
    role: 'owner',
    passwordHash: await hashPassword(password),
    isActive: true,
  });

  console.log('Seeded owner login:', email);
  console.log('Seeded owner password:', password);
  await disconnectDatabase();
}

seedOwner().catch(async (error) => {
  console.error('Failed to seed owner', error);
  await disconnectDatabase();
  process.exit(1);
});
