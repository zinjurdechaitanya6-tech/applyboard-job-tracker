import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function hasAuthCookie(cookieHeader?: string): boolean {
  if (!cookieHeader) return false;
  return cookieHeader
    .split(';')
    .some((part) => part.trim().startsWith('applyboard_token='));
}

function getRequestOrigin(req: Request): string | null {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    return origin.trim();
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      return new URL(referer).origin;
    } catch {
      return null;
    }
  }
  return null;
}

@Injectable()
export class CsrfOriginGuard implements CanActivate {
  private readonly allowedOrigins: Set<string>;

  constructor(config: ConfigService) {
    const raw = config.get<string>('CORS_ORIGIN', 'http://localhost:3000');
    this.allowedOrigins = new Set(
      raw
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
      return true;
    }

    const authHeader = req.headers.authorization;
    const usesBearer =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ');
    if (usesBearer || !hasAuthCookie(req.headers.cookie)) {
      return true;
    }

    const reqOrigin = getRequestOrigin(req);
    if (!reqOrigin || !this.allowedOrigins.has(reqOrigin)) {
      throw new ForbiddenException('CSRF origin check failed.');
    }

    return true;
  }
}
