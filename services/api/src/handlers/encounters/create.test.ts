import { handler } from './create';
import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';

const fakeContext: Context = {} as any;

const VALID_EVENT: APIGatewayProxyEventV2 = {
  body: JSON.stringify({
    patientId: '550e8400-e29b-41d4-a716-446655440000',
    department: 'Emergency Medicine',
    encounterType: 'emergency'
  }),
  headers: {},
  multiValueHeaders: {},
  httpMethod: 'POST',
  isBase64Encoded: false,
  path: '/encounters',
  pathParameters: null,
  queryStringParameters: null,
  multiValueQueryStringParameters: null,
  requestContext: {} as any,
  resource: '',
  stageVariables: null
};

const INVALID_EVENT = {
  ...VALID_EVENT,
  body: JSON.stringify({
    patientId: 'not-a-uuid',
    department: 'Emergency Medicine',
    encounterType: 'unknown'
  })
};

describe('create encounter handler', () => {
  it('returns 201 for valid input', async () => {
    const result = await handler(VALID_EVENT, fakeContext);
    expect(result.statusCode).toBe(201);
    const body = JSON.parse(result.body);
    expect(body.data).toHaveProperty('encounter_id');
  });

  it('throws validation error for invalid input', async () => {
    await expect(handler(INVALID_EVENT as any, fakeContext)).rejects.toThrow();
  });
});
