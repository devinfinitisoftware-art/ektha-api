import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Admin } from '../models/User.js';
import * as AuthService from '../services/auth.service.js';

async function main() {
  const [,, emailArg, passwordArg, firstNameArg = 'Admin', lastNameArg = 'User'] = process.argv;

  if (!emailArg || !passwordArg) {
    console.error('Usage: node scripts/seed-admin.js <email> <password> [firstName] [lastName]');
    process.exit(1);
  }

  await mongoose.connect(env.MONGO_URI, { dbName: env.MONGO_DB, maxPoolSize: 5 });

  const emailLower = String(emailArg).toLowerCase();
  const exists = await Admin.findOne({ email: emailLower }).lean();
  if (exists) {
    console.log('Admin already exists with this email:', emailArg);
    await mongoose.disconnect();
    process.exit(0);
  }

  // Create skeleton admin doc
  let adminDoc = await Admin.create({
    email: emailLower,
    passwordHash: 'temp',              // will be replaced by setUserPassword
    role: 'admin',
    firstName: firstNameArg,
    lastName: lastNameArg,
    permissions: ['*'],                // or ["users.read","users.write","payouts.read","payouts.write"]
    status: 'active'
  });

  // Reuse hashing from your AuthService
  await AuthService.setUserPassword(adminDoc, passwordArg);

  console.log('✅ Admin created:', {
    id: adminDoc._id.toString(),
    email: adminDoc.email,
    role: adminDoc.role,
    permissions: adminDoc.permissions
  });

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
