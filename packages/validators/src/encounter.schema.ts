import { z } from 'zod';

export const CreateEncounterSchema = z.object({
  patientId: z.string().uuid(),
  department: z.string().min(1),
  encounterType: z.enum(['emergency','inpatient','outpatient','observation']),
  priorityLevel: z.enum(['stat','urgent','routine']).optional(),
  admittedAt: z.string().datetime().optional(),
  bedNumber: z.string().optional(),
  chiefComplaintText: z.string().optional(),
});

type CreateEncounter = z.infer<typeof CreateEncounterSchema>;

export type { CreateEncounter };
