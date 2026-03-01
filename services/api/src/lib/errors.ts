export class AppError extends Error {
  code: string;
  details?: Record<string, any>;
  constructor(code: string, details?: Record<string, any>) {
    super(code);
    this.code = code;
    this.details = details;
  }
}
