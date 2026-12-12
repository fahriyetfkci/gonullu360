import { Role } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { sendError } from "../shared/response";

export function restrictProvincialLegacyAccess(req: Request, res: Response, next: NextFunction): void {
  const token = req.headers.authorization?.split(" ")[1];
  if (token) {
    try {
      const user = jwt.verify(token, config.jwtSecret);
      if (typeof user !== "string" && user.role === Role.PROVINCIAL) {
        sendError(res, 403, "Bu modül için İl Başkanı erişimi tanımlanmamış.", "FORBIDDEN");
        return;
      }
    } catch {
      // Existing route middleware handles invalid credentials.
    }
  }
  next();
}
