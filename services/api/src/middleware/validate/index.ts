import { z } from 'zod';
import type { MiddyMiddlewareObj } from '@middy/core';

interface ValidateOptions {
  body?: z.ZodTypeAny;
  queryStringParameters?: z.ZodTypeAny;
  pathParameters?: z.ZodTypeAny;
}

export function validate(options: ValidateOptions): MiddyMiddlewareObj<any, any> {
  return {
    before: (handler, next) => {
      const { event } = handler;
      try {
        if (options.body && event.body) {
          handler.event.validatedBody = options.body.parse(JSON.parse(event.body));
        }
        next();
      } catch (e) {
        throw e;
      }
    }
  };
}
