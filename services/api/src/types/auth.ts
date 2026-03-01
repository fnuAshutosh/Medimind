export interface AuthContext {
  userId: string;
  role: 'PHYSICIAN' | 'NURSE' | 'ADMIN' | 'RESIDENT' | 'ATTENDING';
  department: string;
}
