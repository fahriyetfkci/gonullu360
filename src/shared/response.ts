import { Response } from 'express';

export function sendError(res: Response, status: number, message: string, code: string) {
  return res.status(status).json({ error: message, code });
}

export function sendSuccess<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data });
}
