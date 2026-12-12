import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from './db.js';
import { ensureDemoClass } from './demoSeed.js';
import { ApiError } from './http.js';
import { classesRouter } from './routes/classes.js';
import { tasksRouter } from './routes/tasks.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, data: { status: 'ok', now: new Date().toISOString() } });
});

app.use('/api/classes', classesRouter);
app.use('/api', tasksRouter);

// 生产模式下由 API 直接托管构建后的前端；开发模式走 Vite 代理，这里不会命中
const webDist = path.resolve(process.cwd(), '../web/dist');
if (fs.existsSync(path.join(webDist, 'index.html'))) {
  app.use(express.static(webDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.use((_req, res) => {
  res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: '接口不存在' } });
});

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({
        ok: false,
        error: { code: error.code, message: error.message },
      });
      return;
    }

    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: string }).code;
      if (code === 'P2002') {
        res.status(409).json({
          ok: false,
          error: { code: 'DUPLICATE', message: '这条记录已经存在' },
        });
        return;
      }
      if (code === 'P2025') {
        res.status(404).json({
          ok: false,
          error: { code: 'NOT_FOUND', message: '记录不存在' },
        });
        return;
      }
    }

    console.error(error);
    res.status(500).json({
      ok: false,
      error: { code: 'INTERNAL', message: '服务器开小差了，稍后再试' },
    });
  },
);

const port = Number(process.env.PORT ?? 3001);

async function start(): Promise<void> {
  await ensureDemoClass(false);
  app.listen(port, () => {
    console.log(`不漏 API 已启动: http://localhost:${port}`);
  });
}

start().catch(async (error) => {
  console.error('启动失败', error);
  await prisma.$disconnect();
  process.exit(1);
});
