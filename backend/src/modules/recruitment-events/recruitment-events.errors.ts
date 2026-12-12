export class RecruitmentEventError extends Error {
  constructor(message: string, readonly statusCode: number) {
    super(message);
    this.name = 'RecruitmentEventError';
  }
}
