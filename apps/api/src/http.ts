import type { NextFunction, Request, Response } from 'express';
import type { Class, Member } from '@prisma/client';
import { prisma } from './db.js';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export function ok(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ ok: true, data });
}

export async function getClassByCode(code: string): Promise<Class> {
  if (!/^\d{6}$/.test(code)) {
    throw new ApiError(400, 'BAD_CODE', '班级码是六位数字');
  }
  const cls = await prisma.class.findUnique({ where: { code } });
  if (!cls) {
    throw new ApiError(404, 'CLASS_NOT_FOUND', '班级码不对，检查一下');
  }
  return cls;
}

export async function requireMember(req: Request): Promise<Member & { class: Class }> {
  const memberId = req.header('x-member-id')?.trim();
  if (!memberId) {
    throw new ApiError(401, 'NO_IDENTITY', '请先进入班级');
  }
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    include: { class: true },
  });
  if (!member) {
    throw new ApiError(401, 'MEMBER_NOT_FOUND', '身份已失效，请重新进入班级');
  }
  return member;
}

export function assertInClass(member: Member, cls: Class): void {
  if (member.classId !== cls.id) {
    throw new ApiError(403, 'NOT_IN_CLASS', '你不在这个班级里');
  }
}

export function isCreator(member: Member, cls: Class): boolean {
  return member.nickname === cls.creatorNickname;
}

export function fail(status: number, code: string, message: string): never {
  throw new ApiError(status, code, message);
}
