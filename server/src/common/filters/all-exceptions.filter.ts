import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';
    let error: string | undefined = undefined;
    let details: unknown = undefined;

    if (isHttp) {
      const res = exception.getResponse() as
        | string
        | {
            message?: string | string[];
            error?: string;
            [key: string]: unknown;
          };
      if (typeof res === 'string') {
        message = res;
      } else {
        message = res.message ?? message;
        error = res.error;
        details = res;
      }
    } else if (exception && typeof exception === 'object') {
      details = { name: (exception as any).name, ...(exception as any) };
      message = (exception as any).message ?? message;
    }

    response.status(status).json({
      success: false,
      error: {
        message,
        statusCode: status,
        error,
        path: request?.url,
        method: request?.method,
        timestamp: new Date().toISOString(),
        details,
      },
    });
  }
}
