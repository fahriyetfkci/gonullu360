import { Request, Response, NextFunction } from "express";
import { AuthRequest } from "../../middleware/auth";
import { ProvincialScope, provincialScope } from "./scope";

export function withProvince(handler: (scope: ProvincialScope, req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await handler(await provincialScope(req as AuthRequest), req, res);
    } catch (error) {
      next(error);
    }
  };
}
