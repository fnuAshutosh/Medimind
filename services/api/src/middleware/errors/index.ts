import type { MiddyMiddlewareObj } from '@middy/core';
import type { APIGatewayProxyResultV2 } from 'aws-lambda';

export function errorHandler(): MiddyMiddlewareObj<any, any> {
  return {
    onError: (handler, next) => {
      const err = handler.error;
      console.error('errorHandler caught', err);
      const response: APIGatewayProxyResultV2 = {
        statusCode: err.statusCode || 500,
        body: JSON.stringify({ error: { code: err.code || 'INTERNAL_ERROR', message: err.message } }),
        headers: { 'Content-Type': 'application/json' }
      };

      handler.response = response;
      return next();
    }
  };
}
