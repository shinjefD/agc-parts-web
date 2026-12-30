import { z } from "zod";

export const USERNAME_PATTERN = /^[a-z][a-z0-9._-]{1,31}$/;
export const PIN_PATTERN = /^\d{4,8}$/;

export const loginInputSchema = z.object({
  username: z.string().trim().min(1).max(64),
  pin: z.string().trim().regex(PIN_PATTERN),
});
