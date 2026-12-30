import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { sendSuccess } from "../../shared/response";
import { provincialDashboard } from "./dashboard";
import { reportsRouter } from "./reports";
import { securityRouter } from "./security";
import { volunteerProfileRouter } from "./volunteer-profile";
import { volunteerSearchRouter } from "./volunteer-search";
import { withProvince } from "./with-province";

export const provincialRouter = Router();
provincialRouter.use(authenticate);
provincialRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

provincialRouter.get("/session", withProvince(async ({ user }, _req, res) => {
  sendSuccess(res, {
    name: user.name ?? user.email.split("@")[0],
    province: user.province,
    organization: user.organization,
  });
}));

provincialRouter.get("/dashboard", withProvince(async (scope, _req, res) => {
  sendSuccess(res, await provincialDashboard(scope));
}));

provincialRouter.use(volunteerSearchRouter);
provincialRouter.use(volunteerProfileRouter);
provincialRouter.use(reportsRouter);
provincialRouter.use(securityRouter);
