# MediMind — Agent Rules & AI Coding Assistant Setup
**Version:** 1.0  
**Last Updated:** 2026-02-28  
**Owner:** Engineering Lead  
**Applies To:** Cursor, GitHub Copilot, Claude Code, and any AI coding assistant

> This file defines how AI coding assistants should behave on this project.
> It functions as both a `.cursorrules` / `AGENT.md` config and a
> "get-shit-done" plugin — giving agents the full context to ship
> production-ready MediMind code without back-and-forth.

---

## 🧠 Project Identity

You are working on **MediMind** — an Agentic Clinical Intelligence Platform for hospital physicians.

**Domain:** Healthcare / HealthTech  
**Core Stack:** React 18 + TypeScript + AWS Lambda (Node.js 20) + Python 3.12 + PostgreSQL 16 + NVIDIA NIM + AWS SageMaker + AWS HealthLake (FHIR R4)  
**Infra:** AWS (EKS, Lambda, RDS, HealthLake, EventBridge, SQS, SNS, S3, Cognito, OpenSearch, ElastiCache)

**What this system does:**
- Ingests patient admission events from AWS HealthLake (FHIR R4)
- Routes them through 3 NVIDIA AI agents: Triage → Diagnosis → Care Coordination
- ML models (SageMaker XGBoost + BioBERT + PyTorch) score risk and extract clinical findings
- NVIDIA NIM LLMs (Meditron-70B + Llama 3.1 70B) generate differential diagnoses, SOAP notes, prior auth letters
- Surfaces a physician-review care package in < 60 seconds
- Physician approves with one click → FHIR records updated, RLHF feedback captured

---

## ⚡ Get-Shit-Done Mode

When asked to implement a feature, **default to full implementation** — not scaffolding, not pseudocode, not "here's how you'd do it." Write the real code.

### GSD Checklist — Before Calling Any Task Done:

```
[ ] Working implementation (not a stub or skeleton)
[ ] TypeScript: no `any`, strict types, Zod validation at boundaries
[ ] Python: type hints, Pydantic models, explicit exception handling
[ ] Error handling: every async call wrapped, meaningful errors thrown
[ ] Audit logging: PHI access and clinical mutations logged
[ ] Unit tests: at minimum happy path + one error case
[ ] No console.log/print debug statements
[ ] No hardcoded credentials, secrets, or PHI
[ ] Lambda Powertools decorators on all new Lambda handlers (Python)
[ ] Prisma/SQL queries scoped to current user context
```

---

## 📁 Codebase Context

### Key Files to Know

```
apps/web/src/lib/api-client.ts         ← Typed API client (use this, never raw fetch)
apps/web/src/lib/auth.ts               ← Cognito auth helpers
apps/web/src/components/ui/            ← Design system components
apps/web/src/features/*/               ← Feature modules (encounters, care-plans, analytics)
services/api/src/handlers/             ← Lambda REST handlers
services/api/src/middleware/           ← Middy middleware (auth, audit, validation)
apps/agents/tools/                     ← Agent tool Lambda functions
apps/agents/triage/agent.py            ← Triage Agent (NVIDIA AgentIQ)
apps/agents/diagnosis/agent.py         ← Diagnosis Agent
apps/agents/care_coord/agent.py        ← Care Coordination Agent
packages/shared-types/src/             ← Shared TypeScript types (used by both web + api)
packages/audit-logger/src/             ← Shared audit logging library (USE THIS)
packages/validators/src/               ← Shared Zod schemas (USE THESE, don't redefine)
migrations/                            ← Flyway SQL migrations
infrastructure/terraform/              ← All IaC
```

### Import Conventions

```typescript
// Path aliases configured in tsconfig.json + vite.config.ts
import { api }          from '@/lib/api-client';
import { useAuth }      from '@/lib/auth';
import { Button }       from '@/components/ui/button';
import type { Encounter } from '@medimind/shared-types';
import { EncounterSchema } from '@medimind/validators';
import { auditLogger }  from '@medimind/audit-logger';
```

---

## 🔒 Non-Negotiable Rules (Enforce Always)

### 1. PHI Safety

```typescript
// ❌ AGENT: Never do this
logger.info(`Processing ${patient.fullName} DOB ${patient.dob}`);

// ✅ AGENT: Always do this
logger.info('Processing patient', { patientId, encounterId });
```

```python
# ❌ AGENT: Never do this
print(f"Patient {patient_name}, MRN: {mrn}")

# ✅ AGENT: Always do this
logger.info("Processing patient", extra={"patient_id": patient_id})
```

### 2. No `any` in TypeScript

```typescript
// ❌ The moment you write `any`, the type system fails
function processData(data: any) { ... }

// ✅ Use `unknown` + type narrowing or Zod parse
function processData(data: unknown): ProcessedData {
  return ProcessedDataSchema.parse(data);
}
```

### 3. Every Lambda Handler Must Have

```typescript
// Node.js Lambda
import middy from '@middy/core';
import { cognitoJwtAuthorizer } from '../middleware/auth';
import { auditMiddleware }      from '../middleware/audit';
import { errorHandler }         from '../middleware/errors';
import { requestValidator }     from '../middleware/validate';

export const handler = middy(myBusinessLogic)
  .use(cognitoJwtAuthorizer())
  .use(requestValidator(MyInputSchema))
  .use(auditMiddleware())
  .use(errorHandler());
```

```python
# Python Lambda
from aws_lambda_powertools import Logger, Tracer, Metrics
from aws_lambda_powertools.utilities.typing import LambdaContext

logger = Logger()
tracer = Tracer()
metrics = Metrics()

@logger.inject_lambda_context(log_event=False)  # log_event=False to avoid PHI in logs
@tracer.capture_lambda_handler
@metrics.log_metrics
def handler(event: dict, context: LambdaContext) -> dict:
    ...
```

### 4. Database Queries Always Scoped

```typescript
// ❌ Unscoped — returns all data
await prisma.encounter.findMany()

// ✅ Scoped to authenticated user's context
await prisma.encounter.findMany({
  where: {
    assignedPhysicianId: ctx.user.userId,
    status: { in: ['arrived', 'in-progress'] }
  },
  take: ctx.pagination.limit,
  skip: ctx.pagination.offset
})
```

### 5. AI Outputs: Always Include Attribution

```tsx
// ❌ Bare AI output
<p>{recommendation.content}</p>

// ✅ With attribution badge
<>
  <AIGeneratedBadge
    model={recommendation.modelName}
    version={recommendation.modelVersion}
    confidence={recommendation.confidenceScore}
  />
  <p>{recommendation.content}</p>
</>
```

---

## 🏗️ Code Generation Patterns

### When creating a new Lambda handler (TypeScript)

```typescript
// Template: services/api/src/handlers/{resource}/{action}.ts

import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import middy from '@middy/core';
import { z } from 'zod';
import { prisma }        from '../../lib/db';
import { auditLogger }   from '@medimind/audit-logger';
import { AppError }      from '../../lib/errors';
import { cognitoAuth }   from '../../middleware/auth';
import { validate }      from '../../middleware/validate';
import { errorHandler }  from '../../middleware/errors';
import { respond }       from '../../lib/response';
import type { AuthContext } from '../../types/auth';

// 1. Define input schema
const InputSchema = z.object({
  encounterId: z.string().uuid(),
  // ... other fields
});
type Input = z.infer<typeof InputSchema>;

// 2. Business logic function
async function businessLogic(
  event: APIGatewayProxyEventV2 & { auth: AuthContext; validatedBody: Input }
): Promise<APIGatewayProxyResultV2> {
  const { auth, validatedBody: { encounterId } } = event;

  // 3. Authorization check
  const encounter = await prisma.encounter.findFirst({
    where: { encounterId, assignedPhysicianId: auth.userId }
  });
  if (!encounter) throw new AppError('ENCOUNTER_NOT_FOUND', { encounterId });

  // 4. Audit log PHI access
  await auditLogger.log({
    actionType: 'RECORD_VIEW',
    resourceType: 'encounter',
    resourceId: encounterId,
    userId: auth.userId,
    phiAccessed: false
  });

  // 5. Business operation
  // ... your logic here

  // 6. Return response
  return respond(200, { data: result });
}

// 7. Export with middleware chain
export const handler = middy(businessLogic)
  .use(cognitoAuth())
  .use(validate({ body: InputSchema }))
  .use(errorHandler());
```

---

### When creating a new React feature component

```tsx
// Template: apps/web/src/features/{name}/components/{Name}.tsx

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api }      from '@/lib/api-client';
import { AIGeneratedBadge } from '@/components/ui/ai-generated-badge';
import { RiskBadge }        from '@/components/ui/risk-badge';
import { ClinicalSkeleton } from '@/components/ui/clinical-skeleton';
import { ClinicalError }    from '@/components/ui/clinical-error';
import type { CarePackage } from '@medimind/shared-types';

interface Props {
  encounterId: string;
  onApprove: (carePlanId: string) => void;
}

export function ComponentName({ encounterId, onApprove }: Props) {
  // Data fetching with proper loading/error states
  const { data, isLoading, error, refetch } = useQuery({
    queryKey:    ['care-package', encounterId],
    queryFn:     () => api.encounters.getCarePackage(encounterId),
    staleTime:   30_000,
    retry:       2,
  });

  // Loading state — ALWAYS required for AI content
  if (isLoading) return <ClinicalSkeleton lines={6} />;

  // Error state — ALWAYS required
  if (error) return <ClinicalError error={error} onRetry={refetch} />;

  return (
    <div className="...">
      {/* AI output ALWAYS with badge */}
      <AIGeneratedBadge model={data.soapNote.modelName} />
      {/* ... rest of component */}
    </div>
  );
}
```

---

### When creating a new Agent Tool (Python Lambda)

```python
# Template: apps/agents/tools/{tool_name}/handler.py

import json
from typing import Any
from aws_lambda_powertools import Logger, Tracer
from aws_lambda_powertools.utilities.typing import LambdaContext
from pydantic import BaseModel, Field
import boto3

from shared.errors import ToolInvocationError
from shared.audit import audit_log

logger = Logger()
tracer = Tracer()


class ToolInput(BaseModel):
    """Define all inputs with Pydantic — strict types, validators."""
    session_id: str = Field(..., description="Agent session ID")
    encounter_id: str = Field(..., description="Encounter UUID")
    # ... other required fields


class ToolOutput(BaseModel):
    """Define explicit output schema."""
    # ... output fields
    latency_ms: int
    tool_version: str = "1.0"


@logger.inject_lambda_context(log_event=False)
@tracer.capture_lambda_handler
def handler(event: dict[str, Any], context: LambdaContext) -> dict[str, Any]:
    """
    Agent tool: {describe what this tool does in one sentence}.

    Called by: {TriageAgent | DiagnosisAgent | CareCoordAgent}
    Returns: {brief description of output}
    """
    import time
    start = time.perf_counter()

    # 1. Validate input
    tool_input = ToolInput.model_validate(event)

    logger.info("Tool invoked", extra={
        "session_id": tool_input.session_id,
        "encounter_id": tool_input.encounter_id
    })

    try:
        # 2. Main tool logic
        result = _execute_tool(tool_input)

        # 3. Audit log
        audit_log(
            action_type="TOOL_INVOKED",
            session_id=tool_input.session_id,
            resource_type="agent_tool",
            resource_id=f"{context.function_name}",
            details={"status": "success"}
        )

        latency_ms = int((time.perf_counter() - start) * 1000)

        return ToolOutput(
            **result,
            latency_ms=latency_ms
        ).model_dump()

    except Exception as e:
        logger.error("Tool execution failed", extra={
            "error": str(e),
            "session_id": tool_input.session_id
        })
        raise ToolInvocationError(tool=context.function_name, cause=e) from e


def _execute_tool(tool_input: ToolInput) -> dict[str, Any]:
    """Core tool logic — separated for testability."""
    # ... implementation
    pass
```

---

### When creating a new database migration

```sql
-- File: migrations/V{next_number}__{description}.sql
-- Description: What this migration does and why
-- Author: {your name}
-- Date: 2026-02-28

-- Always wrap in transaction
BEGIN;

-- Always check if object exists before creating
CREATE TABLE IF NOT EXISTS clinical.new_table (
    -- ... columns
);

-- Add to migration registry (automatic with Flyway)
COMMIT;

-- !! NEVER modify existing migration files !!
-- !! NEVER use DROP in production migrations without a runbook !!
```

---

## 🤖 NVIDIA Agent Development Patterns

### Agent Prompt Template

```python
# Always use structured prompts with these sections:
SYSTEM_PROMPT = """You are {role_description}.

CONSTRAINTS:
- Return ONLY valid JSON matching the specified schema
- Never fabricate citations, PMIDs, or clinical evidence
- If information is insufficient, express uncertainty in confidence score
- Never make clinical decisions — only synthesize and present options
- Output must be grounded in the provided patient data

OUTPUT SCHEMA:
{json_schema}
"""

# Always use low temperature for clinical outputs
NIM_CONFIG = {
    "temperature": 0.1,     # Low — clinical precision required
    "top_p": 0.9,
    "max_tokens": 1024,
    "seed": 42,             # Reproducibility for testing
    "response_format": {"type": "json_object"}  # Always structured output
}
```

### Agent Handoff Pattern

```python
# Context bundle MUST be validated before handoff
class AgentHandoff(BaseModel):
    session_id: str
    encounter_id: str
    patient_id: str
    stage: Literal["triage_to_diagnosis", "diagnosis_to_care_coord"]
    context: dict[str, Any]
    handoff_at: datetime

def handoff_to_next_agent(
    current_agent: str,
    next_agent_function_name: str,
    handoff: AgentHandoff
) -> None:
    """Validated, logged agent handoff."""
    logger.info("Agent handoff", extra={
        "from": current_agent,
        "to": next_agent_function_name,
        "session_id": handoff.session_id
    })
    
    # Store in Redis for session continuity
    redis_client.hset(
        f"session:{handoff.session_id}",
        mapping={
            "current_stage": handoff.stage,
            "last_updated": handoff.handoff_at.isoformat(),
            f"{current_agent}_output": json.dumps(handoff.context)
        }
    )
    
    # Invoke next agent
    lambda_client.invoke(
        FunctionName=next_agent_function_name,
        InvocationType='Event',  # Async
        Payload=json.dumps(handoff.model_dump())
    )
```

---

## 🧪 Testing Patterns

### Agent Tool Unit Test Template

```python
# tests/test_{tool_name}.py
import pytest
from unittest.mock import patch, MagicMock
from tools.{tool_name}.handler import handler, ToolInput


VALID_EVENT = {
    "session_id": "550e8400-e29b-41d4-a716-446655440000",
    "encounter_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    # ... required fields
}


class TestToolHappyPath:
    @patch('boto3.client')
    def test_successful_invocation(self, mock_boto, lambda_context):
        mock_boto.return_value.invoke_endpoint.return_value = {
            'Body': MagicMock(read=lambda: b'{"result": "success"}')
        }
        
        result = handler(VALID_EVENT, lambda_context)
        
        assert result['latency_ms'] > 0
        assert 'error' not in result


class TestToolErrorHandling:
    @patch('boto3.client')
    def test_handles_service_unavailable(self, mock_boto, lambda_context):
        from botocore.exceptions import ClientError
        mock_boto.return_value.invoke_endpoint.side_effect = ClientError(
            {'Error': {'Code': '503', 'Message': 'Service unavailable'}}, 'invoke_endpoint'
        )
        
        with pytest.raises(ToolInvocationError):
            handler(VALID_EVENT, lambda_context)
```

### React Component Test Template

```tsx
// ComponentName.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';  // MSW server
import { ComponentName } from './ComponentName';
import { renderWithProviders } from '@/test/utils';

describe('ComponentName', () => {
  it('shows skeleton while loading', () => {
    renderWithProviders(<ComponentName encounterId="test-uuid" onApprove={jest.fn()} />);
    expect(screen.getByTestId('clinical-skeleton')).toBeInTheDocument();
  });

  it('displays AI generated badge with model name', async () => {
    renderWithProviders(<ComponentName encounterId="test-uuid" onApprove={jest.fn()} />);
    await waitFor(() => {
      expect(screen.getByText(/llama-3.1-70b/i)).toBeInTheDocument();
    });
  });

  it('shows error state on API failure', async () => {
    server.use(
      http.get('/v1/encounters/:id/care-package', () => HttpResponse.error())
    );
    renderWithProviders(<ComponentName encounterId="bad-uuid" onApprove={jest.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId('clinical-error')).toBeInTheDocument();
    });
  });
});
```

---

## 📋 Common Tasks — Quick Reference

### "Add a new REST endpoint"
1. Add Zod schema to `packages/validators/src/{resource}.schema.ts`
2. Add TypeScript type to `packages/shared-types/src/{resource}.types.ts`
3. Create handler at `services/api/src/handlers/{resource}/{action}.ts`
4. Register route in `services/api/src/routes.ts`
5. Add to API client at `apps/web/src/lib/api-client.ts`
6. Add unit test at `services/api/src/handlers/{resource}/{action}.test.ts`

### "Add a new agent tool"
1. Create Lambda at `apps/agents/tools/{tool_name}/handler.py`
2. Define input/output Pydantic models
3. Register tool in AgentIQ config for relevant agent
4. Write unit tests at `apps/agents/tests/test_{tool_name}.py`
5. Add Lambda function to Terraform at `infrastructure/terraform/modules/agent-tools/main.tf`
6. Document contract in `API_CONTRACTS.md` under §11

### "Add a new React page"
1. Create feature folder `apps/web/src/features/{name}/`
2. Add route to `apps/web/src/App.tsx`
3. Create page component with loading/error states
4. Add navigation item to `apps/web/src/components/layout/Sidebar.tsx`
5. Write component tests

### "Add a database column"
1. Create migration `migrations/V{next}__{description}.sql`
2. Update Prisma schema `services/api/prisma/schema.prisma`
3. Run `npx prisma generate` to regenerate client
4. Update TypeScript types in `packages/shared-types/`

### "Debug a session error"
1. Get `agent_trace_id` from `clinical.agent_sessions`
2. Open AWS X-Ray Console → search trace ID
3. View CloudWatch Logs: `/medimind/agents/prod` → filter by `session_id`
4. Check Redis: `session:{session_id}` for last known state
5. Review `ai.ml_model_runs` for model errors in that session

---

## 🚫 Things Agents Should Never Do

```
❌ Write PHI (patient names, DOBs, MRNs) anywhere except HealthLake
❌ Create API endpoints without authentication middleware
❌ Skip Zod/Pydantic validation on external inputs
❌ Use `any` type in TypeScript
❌ Hardcode AWS credentials, API keys, or secrets
❌ Query database without user-scoped WHERE clauses
❌ Create migrations that modify existing migration files
❌ Call NIM without NeMo Guardrails active
❌ Let AI agents write to HealthLake without physician approval flag
❌ Log full request bodies that might contain PHI
❌ Use console.log/print in production code
❌ Create S3 buckets without encryption and block_public_access
❌ Deploy to prod without tests passing
❌ Use `temperature > 0.3` for clinical LLM outputs
❌ Skip audit logging on PHI-adjacent operations
```

---

## ✅ Definition of Done

A task is only done when ALL of the following are true:

```
Code:
  [ ] Implements the full feature (no stubs or TODOs)
  [ ] TypeScript: strict types, no any, Zod validation
  [ ] Python: Pydantic models, type hints, Lambda Powertools
  [ ] PHI rules followed (no PHI in logs, errors, or tests)
  [ ] Audit logging in place for clinical mutations

Tests:
  [ ] Unit tests written (happy path + error cases)
  [ ] Tests are passing in CI
  [ ] No real AWS calls in unit tests (mocked)

Quality:
  [ ] ESLint/Ruff passing with no suppressions
  [ ] No debug statements
  [ ] PR description explains what, why, and how

Docs:
  [ ] API contract updated (if new endpoint added)
  [ ] Database doc updated (if schema changed)
  [ ] Agent contract updated (if new tool added)
```

---

## 🔧 Local Dev Setup

```bash
# Prerequisites
node --version    # v20+
python --version  # 3.12+
docker --version  # 25+
aws --version     # v2

# Clone and install
git clone git@github.com:medimind/medimind.git
cd medimind
npm install       # Installs all workspaces
pip install -e apps/agents  # Python agent deps

# Environment setup
cp .env.example .env.local
# Edit .env.local with your AWS profile and LocalStack settings

# Start local services
docker-compose up -d  # PostgreSQL + Redis + LocalStack

# Database setup
npm run db:migrate    # Flyway migrations
npm run db:seed       # Synthetic seed data

# Start development
npm run dev:web       # React frontend on :3000
npm run dev:api       # Lambda API local on :4000 (SAM local)
npm run dev:agents    # Agent service on :5000

# Run all tests
npm run test
pytest apps/agents/tests/
```

---

## 📞 Escalation Contacts

| Issue | Contact | Channel |
|---|---|---|
| PHI / Security incident | Security Lead | PagerDuty — P0 |
| Production outage | On-call engineer | PagerDuty |
| NVIDIA NIM issues | ML Platform team | #ml-platform Slack |
| HealthLake / FHIR issues | Platform Engineering | #platform Slack |
| Clinical logic question | Clinical Advisor | #clinical-review Slack |
| Architecture decision | Engineering Lead | GitHub Discussion |
