import type { ExecutionContext } from '@nestjs/common';

function readIp(req: Record<string, any>) {
  const forwardedFor = req.headers?.['x-forwarded-for'];
  if (Array.isArray(forwardedFor) && forwardedFor[0]) {
    return String(forwardedFor[0]).split(',')[0].trim();
  }
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',')[0].trim();
  }
  return String(req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

function readUserId(req: Record<string, any>) {
  return String(req.user?.sub || req.user?.id || '').trim();
}

function readSchoolId(req: Record<string, any>) {
  return String(req.user?.schoolId || '').trim();
}

export function authThrottleTracker(req: Record<string, any>, _context: ExecutionContext) {
  const email = String(req.body?.email || 'anonymous').trim().toLowerCase();
  return `login:${readIp(req)}:${email || 'anonymous'}`;
}

export function schoolThrottleTracker(req: Record<string, any>, _context: ExecutionContext) {
  const schoolId = readSchoolId(req);
  if (schoolId) {
    return `school:${schoolId}`;
  }
  return `ip:${readIp(req)}`;
}

export function userThrottleTracker(req: Record<string, any>, _context: ExecutionContext) {
  const userId = readUserId(req);
  if (userId) {
    return `user:${userId}`;
  }
  const schoolId = readSchoolId(req);
  if (schoolId) {
    return `school:${schoolId}:ip:${readIp(req)}`;
  }
  return `ip:${readIp(req)}`;
}
