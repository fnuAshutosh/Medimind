# MediMind — Project Rules
**Version:** 1.0  
**Last Updated:** 2026-02-28  
**Owner:** Engineering Lead  
**Applies To:** All engineers working on MediMind

> These rules are non-negotiable. They exist to protect patients, clinicians, and the team.
> If you disagree with a rule, open a GitHub Discussion — don't silently break it.

---

## Table of Contents

1. [Core Principles](#1-core-principles)
2. [PHI & HIPAA Rules](#2-phi--hipaa-rules)
3. [Git & Branching](#3-git--branching)
4. [Code Style & Conventions](#4-code-style--conventions)
5. [TypeScript Rules](#5-typescript-rules)
6. [Python Rules](#6-python-rules)
7. [React / Frontend Rules](#7-react--frontend-rules)
8. [API Design Rules](#8-api-design-rules)
9. [Database Rules](#9-database-rules)
10. [Testing Rules](#10-testing-rules)
11. [Security Rules](#11-security-rules)
12. [AI / LLM Output Rules](#12-ai--llm-output-rules)
13. [Infrastructure Rules](#13-infrastructure-rules)
14. [PR & Review Process](#14-pr--review-process)
15. [Incident Response Rules](#15-incident-response-rules)

---

## 1. Core Principles

### The Golden Rules

```
1. Physicians approve. AI suggests. Never the other way around.
2. PHI never leaves the HIPAA boundary — not in logs, not in errors, not in tests.
3. Failing loudly is better than failing silently, especially in clinical workflows.
4. Every AI output must be explainable, traceable, and reversible.
5. No feature ships without tests. No exception.
```

### Engineering Values

- **Patient Safety First.** When in doubt about a technical decision, ask "what's the worst-case clinical impact?"
- **Boring Technology.** Choose proven tools over exciting new ones for all PHI-adjacent code.
- **Observability by Default.** If it's not logged and traced, it didn't happen.
- **Explicit over Implicit.** Clinical code must be crystal clear. Cleverness kills.

---

## 2. PHI & HIPAA Rules

These are **absolute rules**. Violation may result in immediate removal from project.

### Rule PHI-1: No PHI in Logs

```typescript
// ❌ NEVER — PHI in log output
logger.info(`Processing patient ${patient.fullName}, DOB: ${patient.dateOfBirth}`);

// ✅ CORRECT — use internal IDs only
logger.info(`Processing patient`, { patientId: patient.patientId, encounterId });
```

### Rule PHI-2: No PHI in Error Messages

```typescript
// ❌ NEVER
throw new Error(`Patient John Smith (MRN: 12345) has conflicting records`);

// ✅ CORRECT
throw new AppError('PATIENT_RECORD_CONFLICT', { patientId, encounterId });
```

### Rule PHI-3: No PHI in Test Fixtures

```typescript
// ❌ NEVER — real patient data in tests
const testPatient = { name: "John Smith", dob: "1958-03-15", ssn: "123-45-6789" };

// ✅ CORRECT — synthetic data only
const testPatient = generateSyntheticPatient({ age: 67, gender: 'male' });
// Or use pre-approved synthetic datasets from /fixtures/synthetic/
```

### Rule PHI-4: No PHI in Environment Variables or Config

```yaml
# ❌ NEVER
PATIENT_DEMO_MRN=12345678

# ✅ CORRECT — all patient data via HealthLake at runtime
HEALTHLAKE_DATASTORE_ID=abc123  # OK — not PHI
```

### Rule PHI-5: HealthLake is the PHI Source of Truth

- PostgreSQL stores `patient_id` (UUID) and `fhir_patient_id` only.
- No demographic fields (name, DOB, address, SSN, insurance ID) in PostgreSQL.
- All PHI reads go through HealthLake FHIR API, never cached in plain text.

### Rule PHI-6: LLM Context Must Be De-identified

```python
# Before injecting into any NIM prompt, run de-identification
deidentified_context = deidentify_phi(patient_context)  # Lambda function
# This replaces names → [PATIENT], DOBs → [DOB], MRNs → [MRN], etc.
# Re-identification happens ONLY at the output display layer
```

### Rule PHI-7: Audit Every PHI Access

Every read of PHI-adjacent data must write to `audit.audit_logs`:

```typescript
await auditLogger.log({
  actionType: 'PHI_ACCESS',
  resourceType: 'encounter',
  resourceId: encounterId,
  userId: currentUser.userId,
  phiAccessed: true
});
```

---

## 3. Git & Branching

### Branch Strategy

```
main              → production (protected, requires 2 approvals)
staging           → staging environment (auto-deploy on merge)
dev               → development integration branch
feature/*         → new features  e.g. feature/agent-triage-handoff
fix/*             → bug fixes     e.g. fix/drug-interaction-null-check
hotfix/*          → production hotfixes (branch from main)
chore/*           → non-functional  e.g. chore/upgrade-dependencies
docs/*            → documentation only
```

### Commit Message Format (Conventional Commits)

```
type(scope): short description

[optional body]

[optional footer: JIRA-123, closes #456]
```

**Types:** `feat`, `fix`, `chore`, `docs`, `test`, `refactor`, `perf`, `ci`, `revert`  
**Scopes:** `api`, `ui`, `agents`, `db`, `ml`, `infra`, `auth`, `fhir`, `nim`

```
✅ feat(agents): add drug interaction handoff to care-coord agent
✅ fix(api): handle null risk score in care package response
✅ feat(db): add index on agent_sessions.status for queue query
✅ refactor(nim): extract SOAP note prompt to separate template

❌ fixed stuff
❌ WIP
❌ changes
```

### Branch Rules

- `main` and `staging` are protected — no direct pushes.
- All PRs require at least **2 approvals** for `main`, **1 approval** for `staging`.
- Security/PHI-related changes require approval from a **security reviewer**.
- All CI checks must pass before merge.
- **Squash merge** into `main`. Regular merge into `staging`.
- Delete branches after merge.

---

## 4. Code Style & Conventions

### File Naming

```
TypeScript/React:
  Components:    PascalCase       CarePackageReview.tsx
  Hooks:         camelCase        usePatientQueue.ts
  Utils:         camelCase        formatRiskScore.ts
  Types:         camelCase        types/encounter.types.ts
  Constants:     SCREAMING_SNAKE  constants/RISK_LEVELS.ts
  Tests:         match source     CarePackageReview.test.tsx

Python:
  Modules:       snake_case       risk_model_handler.py
  Classes:       PascalCase       TriageAgent
  Functions:     snake_case       run_risk_model()
  Constants:     SCREAMING_SNAKE  MAX_RETRY_COUNT = 3
  Tests:         test_*.py        test_risk_model_handler.py

Infrastructure:
  Terraform:     snake_case       main.tf, variables.tf, outputs.tf
  Helm charts:   kebab-case       medimind-agents/
```

### Directory Structure

```
medimind/
├── apps/
│   ├── web/                    # React frontend
│   │   ├── src/
│   │   │   ├── components/     # Shared UI components
│   │   │   ├── features/       # Feature-based modules
│   │   │   │   ├── encounters/ # Encounter pages + hooks
│   │   │   │   ├── care-plans/ # Care plan pages + hooks
│   │   │   │   └── analytics/  # Analytics pages + hooks
│   │   │   ├── hooks/          # Global hooks
│   │   │   ├── lib/            # Utilities, API client
│   │   │   ├── stores/         # Zustand stores
│   │   │   └── types/          # TypeScript types
│   └── agents/                 # NVIDIA AgentIQ service (Python)
│       ├── triage/
│       ├── diagnosis/
│       ├── care_coord/
│       └── tools/              # Lambda tool implementations
│
├── services/
│   ├── api/                    # Lambda REST handlers (Node.js)
│   ├── websocket/              # WebSocket handler
│   ├── fhir-bridge/            # HealthLake event bridge
│   └── ml-pipeline/            # SageMaker pipeline definitions
│
├── packages/
│   ├── shared-types/           # Shared TypeScript types (monorepo)
│   ├── audit-logger/           # Shared audit logging library
│   └── validators/             # Shared Zod schemas
│
├── infrastructure/
│   ├── terraform/              # All IaC
│   └── helm/                   # EKS Helm charts
│
├── migrations/                 # Flyway SQL migrations
├── fixtures/                   # Test fixtures (synthetic data only)
└── docs/                       # All .md documentation files
```

---

## 5. TypeScript Rules

```typescript
// tsconfig.json — enforced settings
{
  "compilerOptions": {
    "strict": true,           // ALL strict checks enabled
    "noImplicitAny": true,
    "strictNullChecks": true,
    "noUncheckedIndexedAccess": true,  // Prevents silent undefined
    "exactOptionalPropertyTypes": true
  }
}
```

### Rule TS-1: No `any`. Use `unknown` and narrow.

```typescript
// ❌ NEVER
function processOutput(data: any) { return data.result; }

// ✅ CORRECT
function processOutput(data: unknown): ProcessedResult {
  if (!isProcessedResult(data)) throw new Error('Invalid output shape');
  return data;
}
```

### Rule TS-2: Validate all external data at boundaries

```typescript
// All API inputs validated with Zod at Lambda entry point
const ApproveCarePackageSchema = z.object({
  physicianId:    z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  approvalItems:  z.object({ ... }),
  signature:      z.string().min(10)
});

// Never trust event.body directly
const input = ApproveCarePackageSchema.parse(JSON.parse(event.body ?? '{}'));
```

### Rule TS-3: Explicit return types on all exported functions

```typescript
// ❌ Implicit
export async function getCarePackage(encounterId: string) { ... }

// ✅ Explicit
export async function getCarePackage(encounterId: string): Promise<CarePackageDTO> { ... }
```

### Rule TS-4: Discriminated unions for status types

```typescript
// ❌ String literals scattered everywhere
if (session.status === 'awaiting_review') { ... }

// ✅ Discriminated union
type SessionStatus =
  | { status: 'initiated' }
  | { status: 'triage_running' }
  | { status: 'awaiting_review'; generatedAt: Date }
  | { status: 'physician_approved'; approvedBy: string; approvedAt: Date }
  | { status: 'error'; errorCode: string; canRetry: boolean };
```

### Rule TS-5: Never use non-null assertion (`!`) in clinical code

```typescript
// ❌ NEVER in clinical paths
const score = riskAssessment!.score;

// ✅ Explicit guard
const score = riskAssessment?.score ?? throwIfMissing('risk_score');
```

---

## 6. Python Rules

### Rule PY-1: Type hints everywhere

```python
# ❌
def run_risk_model(features, session_id):
    ...

# ✅
def run_risk_model(features: RiskFeatures, session_id: str) -> RiskModelOutput:
    ...
```

### Rule PY-2: Pydantic models for all data structures

```python
from pydantic import BaseModel, Field, validator

class RiskFeatures(BaseModel):
    age: int = Field(ge=0, le=120)
    diabetes: bool
    troponin_i_latest: float | None = Field(default=None, ge=0)
    
    @validator('age')
    def age_must_be_adult(cls, v: int) -> int:
        # Clinical system — pediatrics is out of scope
        if v < 18:
            raise ValueError('Patient must be 18+')
        return v
```

### Rule PY-3: Explicit exception handling

```python
# ❌
try:
    result = sagemaker_client.invoke_endpoint(...)
except Exception as e:
    logger.error(e)
    raise

# ✅
try:
    result = sagemaker_client.invoke_endpoint(
        EndpointName=endpoint_name,
        Body=json.dumps(features)
    )
except sagemaker_client.exceptions.ModelError as e:
    logger.error("SageMaker model error", extra={"endpoint": endpoint_name, "error_code": e.response['Error']['Code']})
    raise ModelInvocationError(endpoint=endpoint_name, cause=e) from e
except ClientError as e:
    logger.error("AWS client error", extra={"service": "sagemaker", "error": str(e)})
    raise ServiceUnavailableError("sagemaker") from e
```

### Rule PY-4: Lambda Powertools on every Lambda

```python
from aws_lambda_powertools import Logger, Tracer, Metrics
from aws_lambda_powertools.utilities.typing import LambdaContext

logger = Logger()
tracer = Tracer()
metrics = Metrics()

@logger.inject_lambda_context(log_event=True)
@tracer.capture_lambda_handler
@metrics.log_metrics
def handler(event: dict, context: LambdaContext) -> dict:
    ...
```

---

## 7. React / Frontend Rules

### Rule UI-1: Feature-based module structure

Each feature owns its own components, hooks, and types. No cross-feature imports except through `packages/shared-*`.

```
features/care-plans/
├── components/
│   ├── CarePackageReview.tsx
│   ├── DifferentialDxCard.tsx
│   └── ApprovalActionBar.tsx
├── hooks/
│   ├── useCarePackage.ts
│   └── useApproval.ts
├── types/
│   └── care-plan.types.ts
└── index.ts   ← public API of the feature
```

### Rule UI-2: AI output always labeled

Every component displaying AI-generated content **must** include an `AIGeneratedBadge` component.

```tsx
// ❌ NEVER display AI output without attribution
<p>{soapNote.text}</p>

// ✅ REQUIRED
<AIGeneratedBadge model={soapNote.modelName} confidence={soapNote.confidence} />
<p>{soapNote.text}</p>
```

### Rule UI-3: Clinical colors are semantic — not decorative

```typescript
// tokens/colors.ts — semantic only
export const CLINICAL_COLORS = {
  critical: '#ef4444',    // RED — reserved for CRITICAL risk/alerts ONLY
  high:     '#f97316',    // ORANGE — HIGH risk ONLY
  moderate: '#eab308',    // YELLOW — MODERATE risk ONLY
  normal:   '#22c55e',    // GREEN — NORMAL/LOW ONLY
  ai:       '#00d4ff',    // CYAN — AI-generated content
  pending:  '#7b4fff',    // PURPLE — processing/pending states
} as const;

// ❌ NEVER use red for non-clinical decorative purposes
// ❌ NEVER use green to mean "approved" in a clinical context (use blue/purple)
```

### Rule UI-4: Loading states required for all AI content

```tsx
// ❌ No loading state
const { data } = useCarePackage(encounterId);
return <CarePackageView data={data} />;

// ✅ Required skeleton + error state
const { data, isLoading, error } = useCarePackage(encounterId);
if (isLoading) return <CarePackageSkeleton />;
if (error)    return <ClinicalErrorState error={error} canRetry />;
return <CarePackageView data={data} />;
```

### Rule UI-5: No direct fetch calls — use the API client

```typescript
// ❌
const response = await fetch(`/v1/encounters/${id}/care-package`);

// ✅ Always use the typed API client
import { api } from '@/lib/api-client';
const carePackage = await api.encounters.getCarePackage(encounterId);
```

---

## 8. API Design Rules

### Rule API-1: All mutations require idempotency keys

`POST` endpoints that create or modify clinical records must accept and honor `X-Idempotency-Key`.

### Rule API-2: Never expose internal IDs in errors

```json
// ❌ Internal detail exposed
{ "error": "No record found in clinical.agent_sessions WHERE session_id = 'abc' AND encounter_id = 'xyz'" }

// ✅ Safe error response
{ "error": { "code": "SESSION_NOT_FOUND", "message": "Session not found" } }
```

### Rule API-3: Versioning is mandatory

All endpoints are prefixed with `/v1`. Breaking changes require `/v2` with a deprecation timeline.

### Rule API-4: PHI never in query params or path

```
// ❌ PHI in URL (appears in access logs)
GET /patients/John-Smith/DOB/1958-03-15

// ✅ Internal UUID in URL — PHI from HealthLake
GET /patients/uuid-here
```

### Rule API-5: Pagination required for all list endpoints

No list endpoint returns unbounded results. Default `limit: 20`, max `limit: 100`.

---

## 9. Database Rules

### Rule DB-1: Migrations are forward-only

Never modify an existing Flyway migration file. Create a new one.

### Rule DB-2: No raw SQL in application code

Use Prisma ORM for all PostgreSQL queries. Raw SQL only in migrations.

```typescript
// ❌ Raw SQL in Lambda handler
const result = await db.query(`SELECT * FROM clinical.encounters WHERE...`);

// ✅ Prisma
const encounter = await prisma.encounter.findUnique({
  where: { encounterId },
  include: { agentSessions: true }
});
```

### Rule DB-3: Every query must be scoped

Never query a table without a WHERE clause that limits to current user/context.

```typescript
// ❌ Returns all encounters across all hospitals
const encounters = await prisma.encounter.findMany();

// ✅ Always scoped to current user's department/assignment
const encounters = await prisma.encounter.findMany({
  where: {
    assignedPhysicianId: currentUser.userId,
    status: { in: ['arrived', 'in-progress'] }
  }
});
```

### Rule DB-4: Audit log is append-only — never update or delete

The application `app_rw` role has no UPDATE or DELETE on `audit.audit_logs`. This is enforced at the database level, not just application level.

### Rule DB-5: No PHI in PostgreSQL

See PHI-5. PostgreSQL stores UUIDs and operational metadata only.

---

## 10. Testing Rules

### Rule TEST-1: Coverage minimums (enforced in CI)

| Layer | Minimum Coverage |
|---|---|
| Lambda handlers | 80% |
| Agent tool functions | 90% |
| Shared utilities | 90% |
| React components | 70% |
| ML preprocessing | 85% |

### Rule TEST-2: No real AWS calls in unit tests

All AWS SDK calls must be mocked (jest.mock or moto for Python). LocalStack for integration tests.

```python
# ✅ Correct — mock SageMaker in unit test
@patch('boto3.client')
def test_risk_model_invocation(mock_boto):
    mock_boto.return_value.invoke_endpoint.return_value = {
        'Body': io.BytesIO(json.dumps({'risk_score': 0.87}).encode())
    }
    result = run_risk_model(features=sample_features)
    assert result.risk_score == 0.87
```

### Rule TEST-3: Synthetic data only

All test fixtures use synthetic patient data from `/fixtures/synthetic/`. Never use real MRNs, names, or DOBs in tests.

### Rule TEST-4: Critical paths need integration tests

All paths involving PHI access, AI session creation, and care plan approval require integration tests using LocalStack + testcontainers.

### Rule TEST-5: AI output tests must be deterministic

Use `seed=42` and `temperature=0` when testing LLM-involving code. Mock the NIM endpoint entirely in unit tests.

---

## 11. Security Rules

### Rule SEC-1: No secrets in code or environment files

All secrets via AWS Secrets Manager. Local dev uses `.env.local` (gitignored) for non-sensitive config only.

```bash
# ❌ NEVER
DATABASE_URL=postgres://admin:SuperSecret123@prod-db.xxx.rds.amazonaws.com/medimind

# ✅ Fetch at runtime from Secrets Manager
aws secretsmanager get-secret-value --secret-id medimind/prod/db-credentials
```

### Rule SEC-2: Dependency scanning runs on every PR

Snyk + Trivy must pass. Critical and high vulnerabilities block merge. Medium vulnerabilities require comment explaining why safe.

### Rule SEC-3: Container images from approved base list only

All containers must use images from the approved list in `/infrastructure/approved-base-images.txt`. No `latest` tag in production.

### Rule SEC-4: All IaC scanned before apply

Checkov must pass (`checkov -d infrastructure/terraform/`). HIPAA + AWS security best practice rules enforced.

### Rule SEC-5: Penetration testing before any new endpoint release

New API endpoints require OWASP ZAP automated scan in staging before promoting to production.

---

## 12. AI / LLM Output Rules

### Rule AI-1: All LLM outputs stored with provenance

Every NIM invocation logs: model name, version, temperature, seed, input hash, output, latency. Stored in `ai.ml_model_runs`.

### Rule AI-2: No autonomous clinical actions

AI agents can gather, analyze, and draft. They cannot:
- Write to HealthLake without physician approval
- Send notifications that imply clinical decisions
- Auto-approve anything

### Rule AI-3: Confidence scores mandatory

Every AI recommendation must include a `confidence_score` (0.0-1.0). No recommendation without it.

### Rule AI-4: Evidence grounding required for differential diagnosis

Differential diagnosis recommendations must include at least one `supportingEvidence` citation from the RAG corpus. No citations = recommendation flagged as ungrounded and displayed with a warning.

### Rule AI-5: NeMo Guardrails always active

NeMo Guardrails are not optional. They run on every NIM prompt, every time. Disabling is a security incident.

### Rule AI-6: RLHF feedback loop is sacred

Every physician edit or rejection must be captured in `ai.feedback_rlhf`. This data trains the next model version. Missing feedback = broken improvement loop.

---

## 13. Infrastructure Rules

### Rule INFRA-1: No manual changes to production

All production infrastructure changes via Terraform. Manual Console changes are a security incident.

### Rule INFRA-2: Everything tagged

All AWS resources must have tags:

```hcl
tags = {
  Project     = "medimind"
  Environment = "prod"           # prod | staging | dev
  Team        = "platform"       # platform | ml | frontend | agents
  CostCenter  = "medimind-poc"
  PHIAdjacent = "true"           # Required for all HIPAA-scope resources
  ManagedBy   = "terraform"
}
```

### Rule INFRA-3: Multi-AZ for all stateful services

RDS, ElastiCache, and OpenSearch must be Multi-AZ in production. Single-AZ only in dev.

### Rule INFRA-4: Encryption everywhere

KMS encryption required for all S3 buckets, RDS instances, ElastiCache clusters, and SQS queues that handle clinical data.

### Rule INFRA-5: No public S3 buckets

All S3 buckets must have `block_public_access = true`. No exceptions.

---

## 14. PR & Review Process

### PR Requirements

- [ ] Title follows Conventional Commits format
- [ ] Description includes: What, Why, How, Testing done, Screenshots (for UI)
- [ ] All CI checks pass (lint, typecheck, tests, security scan)
- [ ] Self-reviewed (read your own diff before requesting review)
- [ ] No debug/console.log/print statements left in code
- [ ] No hardcoded strings for clinical terminology (use constants)
- [ ] No TODO comments without a JIRA ticket number

### PR Size Guidelines

```
Ideal:       < 400 lines changed
Acceptable:  400-800 lines
Large:       800-1500 lines (requires 3 reviewers)
Mega:        > 1500 lines (must be broken up — reviewer can reject)
```

### Review Checklist for Reviewers

- [ ] PHI handling rules followed
- [ ] AI outputs properly labeled and audited
- [ ] Error handling is explicit — no silent failures
- [ ] Tests cover the change
- [ ] No performance issues (no N+1 queries, no unbounded lists)
- [ ] Security implications considered

### Emergency Hotfix Process

```
1. Branch: hotfix/brief-description from main
2. Fix + test
3. Open PR — label: [HOTFIX]
4. Single approval from senior engineer (expedited review)
5. Deploy to staging — 15 min smoke test
6. Merge to main → deploy to production
7. Immediately backport to staging and dev branches
```

---

## 15. Incident Response Rules

### Severity Levels

| Level | Definition | Response Time | Examples |
|---|---|---|---|
| P0 | Production down or PHI breach | 15 minutes | Database unreachable, PHI leaked to logs |
| P1 | Major feature broken, patients affected | 1 hour | Care package not loading, agent errors > 10% |
| P2 | Degraded performance, workaround exists | 4 hours | High latency, model endpoint slow |
| P3 | Minor issue, no patient impact | 24 hours | UI glitch, analytics wrong |

### PHI Breach Protocol (P0)

```
1. Immediately alert Security Lead + Engineering Lead via PagerDuty
2. Identify scope: what PHI, how many patients, what exposure
3. Disable affected system component if necessary
4. DO NOT discuss specifics on Slack, Teams, or email
5. Document in private incident channel only
6. Notify HIPAA Privacy Officer within 1 hour
7. Legal review before any external communication
8. File breach report within HIPAA 60-day window if required
```

### Post-Incident Requirements

Every P0 and P1 incident requires a blameless post-mortem within 5 business days:
- Timeline of events
- Root cause analysis (5 Whys)
- What went well
- Action items with owners and due dates
- Filed in `/docs/post-mortems/YYYY-MM-DD-title.md`
