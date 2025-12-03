import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';

type SignInDto = { email: string; password: string };
type RefreshDto = { refresh_token: string };

type JwtRequestUser = {
  sub: number;
  email: string;
  role: string;
};

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('login')
  signIn(@Body() body: SignInDto) {
    return this.authService.signIn(body.email, body.password);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() body: RefreshDto) {
    return this.authService.refreshTokens(body.refresh_token);
  }

  @Get('me')
  getMe(@Req() req: Request) {
    const user = req['user'] as JwtRequestUser | undefined;
    return this.authService.getMe(user?.sub as number);
  }
}
