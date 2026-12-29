import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from './auth.decorator.js';
import { AuthService } from './auth.service.js';
import { getRefreshCookie } from './auth.guard.js';

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() body: Record<string, unknown>) {
    return this.authService.register(body);
  }

  @Public()
  @Post('login')
  login(@Body() body: Record<string, unknown>) {
    return this.authService.login(body);
  }

  @Public()
  @Post('verify-otp')
  async verifyOtp(
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.verifyOtp(body);
    response.cookie('gym_access', result.accessToken, {
      ...cookieOptions(),
      maxAge: this.authService.accessMaxAge(),
    });
    response.cookie('gym_refresh', result.refreshToken, {
      ...cookieOptions(),
      maxAge: this.authService.refreshMaxAge(),
    });
    return { user: result.user };
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.refresh(getRefreshCookie(request));
    response.cookie('gym_access', result.accessToken, {
      ...cookieOptions(),
      maxAge: this.authService.accessMaxAge(),
    });
    return { refreshed: true };
  }

  @Public()
  @Post('logout')
  logout(@Res({ passthrough: true }) response: Response) {
    response.clearCookie('gym_access', cookieOptions());
    response.clearCookie('gym_refresh', cookieOptions());
    return { signedOut: true };
  }

  @Get('me')
  currentUser(@Req() request: Request & { user: Parameters<AuthService['currentUser']>[0] }) {
    return this.authService.currentUser(request.user);
  }
}
