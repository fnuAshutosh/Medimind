import type { APIGatewayProxyResultV2 } from 'aws-lambda';

export function respond(statusCode: number, body: any): APIGatewayProxyResultV2 {
  return {
    statusCode,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  };
}
