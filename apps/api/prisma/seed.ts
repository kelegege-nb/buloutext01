import { ensureDemoClass } from '../src/demoSeed.js';
import { prisma } from '../src/db.js';

await ensureDemoClass(true);
console.log('示例班级已重建：班级码 202601，创建者昵称 学委');
await prisma.$disconnect();
