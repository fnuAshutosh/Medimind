import type { MiddyMiddlewareObj } from '@middy/core';

export function cognitoAuth(): MiddyMiddlewareObj<any, any> {
  return {
    before: (handler, next) => {
      // fake auth context for now
      handler.event.auth = {
        userId: '00000000-0000-0000-0000-000000000000',
        role: 'PHYSICIAN',
        department: 'Emergency Medicine',
      };
      next();
    }
  };
}
