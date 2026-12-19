import { api } from "../../server/bank.js";
export default (req, ctx) => api(req, ctx.ip);
export const config = { path: "/api" };
