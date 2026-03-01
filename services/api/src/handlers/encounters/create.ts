import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import middy from '@middy/core';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import { auditLogger } from '@medimind/audit-logger';
import { AppError } from '../../lib/errors';
import { cognitoAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { errorHandler } from '../../middleware/errors';
import { respond } from '../../lib/response';
import type { AuthContext } from '../../types/auth';
import { CreateEncounterSchema } from '@medimind/validators';
import type { CreateEncounter } from '@medimind/shared-types';

// input schema already imported above

async function businessLogic(
  event: APIGatewayProxyEventV2 & { auth: AuthContext; validatedBody: CreateEncounter }
): Promise<APIGatewayProxyResultV2> {
  const {
    auth,
    validatedBody: { patientId, department, encounterType, priorityLevel, admittedAt, bedNumber, chiefComplaintText }
  } = event;

  // scope check - department must match user or user must be admin
  if (auth.role !== 'ADMIN' && auth.department !== department) {
    throw new AppError('DEPARTMENT_ACCESS_DENIED');
  }

  // audit log PHI access (we're referencing patientId only)
  await auditLogger.log({
    actionType: 'PHI_ACCESS',
    resourceType: 'encounter',
    resourceId: patientId,
    userId: auth.userId,
    phiAccessed: false // no PHI fields here
  });

  // risk scoring placeholder - in real code would call SageMaker / ML model
  const riskScore = Math.random();
  const riskLevel = riskScore > 0.8 ? 'CRITICAL' : riskScore > 0.5 ? 'HIGH' : 'MODERATE';

  const encounter = await prisma.encounter.create({
    data: {
      patient_id: patientId,
      department,
      encounter_type: encounterType,
      priority_level: priorityLevel,
      admitted_at: admittedAt ? new Date(admittedAt) : undefined,
      bed_number: bedNumber,
      chief_complaint_text: chiefComplaintText,
      status: 'arrived',
      // risk fields may live in ai model or separate table; using free text for demo
      // assume encounter has risk_score and risk_level columns
      risk_score: riskScore,
      risk_level: riskLevel
    }
  });

  return respond(201, { data: encounter });
}

export const handler = middy(businessLogic)
  .use(cognitoAuth())
  .use(validate({ body: CreateEncounterSchema }))
  .use(errorHandler());
