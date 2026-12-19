import { scheduled } from "../../server/bank.js";
export default async () => {
  await scheduled();
  return new Response(null, { status: 204 });
};
export const config = { schedule: "5 22,23 * * *" };
