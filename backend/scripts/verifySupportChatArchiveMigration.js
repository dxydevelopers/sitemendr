require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const column = await prisma.$queryRawUnsafe(`SELECT column_name FROM information_schema.columns WHERE table_name = 'ChatSession' AND column_name = 'archivedAt'`);
  const index = await prisma.$queryRawUnsafe(`SELECT indexname FROM pg_indexes WHERE tablename = 'ChatSession' AND indexname = 'ChatSession_archivedAt_status_updatedAt_idx'`);
  console.log(JSON.stringify({ columnPresent: column.length > 0, indexPresent: index.length > 0 }));
}

main().catch(error => {
  console.error('Could not verify support chat archive migration:', error.message);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
