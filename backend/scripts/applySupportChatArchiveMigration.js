require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required to apply the support chat archive migration.');
  process.exit(1);
}
if (!process.argv.includes('--confirm')) {
  console.error('This changes the configured database. Re-run with -- --confirm after verifying DATABASE_URL.');
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'migrations', 'support_chat_archive.sql'), 'utf8');
  const statements = sql.split(';').map(statement => statement.trim()).filter(Boolean);
  for (const statement of statements) await prisma.$executeRawUnsafe(statement);
  console.log(`Applied ${statements.length} support chat archive schema statements.`);
}

main()
  .catch(error => {
    console.error('Support chat archive migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
