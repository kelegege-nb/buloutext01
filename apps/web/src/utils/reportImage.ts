import type { WeeklyReportDto } from '@/api/types';

const DISPLAY = '"Kaiti SC", "STKaiti", "KaiTi", "Songti SC", serif';
const BODY = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const MONO = '"Cascadia Mono", "Consolas", "SFMono-Regular", monospace';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

/**
 * 周报分享图。
 * 1080×1440，图片底部固定带班级码——这是产品唯一的增长入口。
 */
export async function renderReportImage(report: WeeklyReportDto): Promise<Blob> {
  const width = 1080;
  const height = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持 Canvas');

  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, '#fbfcfe');
  background.addColorStop(1, '#f1f4f8');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(23,32,43,.055)';
  for (let x = 36; x < width; x += 36) {
    for (let y = 36; y < height; y += 36) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 右上角雷达
  ctx.save();
  ctx.translate(width - 180, 170);
  ctx.strokeStyle = 'rgba(43,109,229,.13)';
  ctx.lineWidth = 2;
  for (const radius of [118, 78, 38]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -118);
  ctx.strokeStyle = 'rgba(43,109,229,.48)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#2B6DE5';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(62, -54, 7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(43,109,229,.5)';
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#17202B';
  ctx.font = `96px ${DISPLAY}`;
  ctx.fillText('不漏', 88, 190);

  ctx.strokeStyle = 'rgba(43,109,229,.5)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(96, 214);
  ctx.bezierCurveTo(180, 198, 258, 204, 318, 214);
  ctx.stroke();

  ctx.fillStyle = '#6b7583';
  ctx.font = `22px ${MONO}`;
  ctx.fillText('BULOU · WEEKLY REPORT', 92, 264);

  ctx.fillStyle = '#2b6de5';
  ctx.font = `600 30px ${MONO}`;
  ctx.fillText(report.weekLabel, 92, 334);

  ctx.fillStyle = '#17202b';
  ctx.font = `600 58px ${BODY}`;
  ctx.fillText(report.className, 92, 404, width - 200);

  const cardX = 64;
  const cardY = 452;
  const cardW = width - 128;
  const cardH = 610;
  ctx.save();
  ctx.shadowColor = 'rgba(23,32,43,.10)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  roundRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  const stats = [
    { label: '本周完成', value: String(report.myCompleted), color: '#17202b' },
    {
      label: '逾期未交',
      value: String(report.overdue),
      color: report.overdue > 0 ? '#8b3a3a' : '#17202b',
    },
    { label: '班级平均完成率', value: `${report.classAverage}%`, color: '#2b6de5' },
    { label: '连续未逾期周数', value: String(report.streakWeeks), color: '#4caf7d' },
  ];

  const cellW = cardW / 2;
  const cellH = cardH / 2;
  stats.forEach((stat, index) => {
    const cx = cardX + (index % 2) * cellW;
    const cy = cardY + Math.floor(index / 2) * cellH;

    ctx.fillStyle = '#939daa';
    ctx.font = `24px ${BODY}`;
    ctx.fillText(stat.label, cx + 54, cy + 78);

    ctx.fillStyle = stat.color;
    ctx.font = `700 104px ${MONO}`;
    ctx.fillText(stat.value, cx + 50, cy + 208);
  });

  ctx.strokeStyle = 'rgba(23,32,43,.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 44, cardY + cellH);
  ctx.lineTo(cardX + cardW - 44, cardY + cellH);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cardX + cellW, cardY + 42);
  ctx.lineTo(cardX + cellW, cardY + cardH - 42);
  ctx.stroke();

  ctx.fillStyle = '#6b7583';
  ctx.font = `23px ${BODY}`;
  ctx.fillText(
    `本周 ${report.taskCount} 件任务 · ${report.memberCount} 人班级`,
    92,
    1122,
  );

  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = 'rgba(23,32,43,.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, 1182);
  ctx.lineTo(width - 80, 1182);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#939daa';
  ctx.font = `20px ${MONO}`;
  ctx.fillText('CLASS CODE · 把班级码发给同学', 92, 1262);

  ctx.fillStyle = '#17202b';
  ctx.font = `700 66px ${MONO}`;
  ctx.fillText(report.classCode, 92, 1348);

  // 手写感印章
  ctx.save();
  ctx.translate(width - 210, 1318);
  ctx.rotate(-0.16);
  ctx.strokeStyle = 'rgba(179,74,74,.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(-88, -58, 176, 116);
  ctx.fillStyle = 'rgba(179,74,74,.72)';
  ctx.font = `600 44px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('不漏', 0, 10);
  ctx.textAlign = 'left';
  ctx.restore();

  ctx.fillStyle = '#9aa3ad';
  ctx.font = `20px ${BODY}`;
  ctx.fillText('一个班只要一个人录入，全班都不会漏交。', 92, 1402);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('图片生成失败'));
    }, 'image/png');
  });
}
