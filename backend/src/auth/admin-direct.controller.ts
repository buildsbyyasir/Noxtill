import {
  Controller,
  Get,
  NotFoundException,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { Public } from '../common/decorators/public.decorator';
import { AuthService, type RequestMeta } from './auth.service';
import {
  cookieName,
  cookiesSecure,
  readCookie,
  setDeviceCookie,
  setSessionCookies,
} from './security/auth-cookies';

/**
 * Owner-only direct admin entry (temporary, while the owner tests the app).
 *
 * Off unless ADMIN_DIRECT_SECRET (>= 32 chars) and ADMIN_DIRECT_USER_ID are set.
 * 1. A one-time enrollment code (signed, expires in <= 30 min, single use per
 *    process) is generated on the server and opened once in the owner's browser:
 *    GET /api/v1/auth/admin-direct/enroll?code=...
 *    That sets a signed HttpOnly "admin pass" in that browser only (400 days).
 * 2. GET /api/v1/auth/admin-direct then signs that browser in as
 *    ADMIN_DIRECT_USER_ID and redirects to the dashboard. Without a valid pass
 *    it answers 404, so for everyone else nothing changes.
 * Revoke every pass by changing ADMIN_DIRECT_SECRET (or unsetting it).
 */
const MAX_ENROLL_WINDOW_MS = 30 * 60_000;
const PASS_MAX_AGE_MS = 400 * 24 * 3600_000;
const usedEnrollNonces = new Set<string>();

const passCookie = () => `${cookiesSecure() ? '__Host-' : ''}nx_adm`;

function config(): { secret: string; userId: string } | null {
  const secret = process.env.ADMIN_DIRECT_SECRET ?? '';
  const userId = process.env.ADMIN_DIRECT_USER_ID ?? '';
  if (secret.length < 32 || !userId) return null;
  return { secret, userId };
}

function sign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** enroll code: <expMs>.<nonce>.<sig over "enroll|exp|nonce"> */
function enrollCodeValid(secret: string, code: string | undefined): boolean {
  if (!code || code.length > 200) return false;
  const [exp, nonce, sig, extra] = code.split('.');
  if (!exp || !nonce || !sig || extra !== undefined) return false;
  const expMs = Number(exp);
  const now = Date.now();
  if (
    !Number.isFinite(expMs) ||
    expMs < now ||
    expMs - now > MAX_ENROLL_WINDOW_MS
  )
    return false;
  if (!same(sign(secret, `enroll|${exp}|${nonce}`), sig)) return false;
  if (usedEnrollNonces.has(nonce)) return false;
  usedEnrollNonces.add(nonce);
  return true;
}

/** pass: v1.<userId>.<nonce>.<sig over "pass|v1|userId|nonce"> */
function makePass(secret: string, userId: string): string {
  const nonce = randomBytes(24).toString('base64url');
  return `v1.${userId}.${nonce}.${sign(secret, `pass|v1|${userId}|${nonce}`)}`;
}

function passValid(secret: string, userId: string, pass: string | undefined) {
  if (!pass || pass.length > 300) return false;
  const [v, uid, nonce, sig, extra] = pass.split('.');
  if (v !== 'v1' || uid !== userId || !nonce || !sig || extra !== undefined)
    return false;
  return same(sign(secret, `pass|v1|${uid}|${nonce}`), sig);
}

function meta(req: Request, res: Response): RequestMeta {
  let deviceId = readCookie(req, cookieName.device());
  if (!deviceId) {
    deviceId = randomBytes(32).toString('base64url');
    setDeviceCookie(res, deviceId);
  }
  return {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
    deviceId,
  };
}

@Controller('auth/admin-direct')
export class AdminDirectController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get('enroll')
  async enroll(
    @Query('code') code: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const cfg = config();
    if (!cfg || !enrollCodeValid(cfg.secret, code))
      throw new NotFoundException();
    res.cookie(passCookie(), makePass(cfg.secret, cfg.userId), {
      httpOnly: true,
      secure: cookiesSecure(),
      sameSite: 'lax',
      path: '/',
      maxAge: PASS_MAX_AGE_MS,
    });
    return this.signIn(cfg.userId, req, res);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get()
  async direct(@Req() req: Request, @Res() res: Response) {
    const cfg = config();
    if (
      !cfg ||
      !passValid(cfg.secret, cfg.userId, readCookie(req, passCookie()))
    )
      throw new NotFoundException();
    return this.signIn(cfg.userId, req, res);
  }

  private async signIn(userId: string, req: Request, res: Response) {
    const tokens = await this.authService.adminDirectSignIn(
      userId,
      meta(req, res),
    );
    setSessionCookies(res, tokens);
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, '/dashboard');
  }
}
