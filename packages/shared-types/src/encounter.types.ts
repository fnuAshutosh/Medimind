export interface Encounter {
  encounterId: string;
  patientId: string;
  department: string;
  encounterType: 'emergency' | 'inpatient' | 'outpatient' | 'observation';
  priorityLevel: 'stat' | 'urgent' | 'routine';
  admittedAt?: string;
  dischargedAt?: string;
  bedNumber?: string;
  chiefComplaintText?: string;
  assignedPhysicianId?: string;
  status: 'arrived' | 'in-progress' | 'finished' | 'cancelled' | 'on-leave';
}
