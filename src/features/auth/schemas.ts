import { z } from "zod";
import {
  acceptedSchema,
  emailSchema,
  optionalPhoneSchema,
  passwordSchema,
  personNameSchema,
} from "@/lib/validation";

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string("required").min(1, "required").max(200, "tooLong"),
  next: z.string().optional(),
});

export const registerSchema = z.object({
  fullName: personNameSchema,
  email: emailSchema,
  phone: optionalPhoneSchema,
  password: passwordSchema,
  acceptTerms: acceptedSchema,
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

const newPassword = z
  .object({
    token: z.string().min(1),
    password: passwordSchema,
    passwordConfirm: z.string("required"),
  })
  .refine((value) => value.password === value.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "passwordsDoNotMatch",
  });

export const resetPasswordSchema = newPassword;
export const acceptInviteSchema = newPassword;
export const verifyEmailSchema = z.object({ token: z.string().min(1) });
