// This is a placeholder route registration file. Real API Gateway mapping happens in deployment infra.

export const routes = [
  {
    method: 'POST',
    path: '/encounters',
    handler: 'handlers/encounters/create.handler'
  }
];
