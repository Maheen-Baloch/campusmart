import type { FieldErrors } from "@/lib/validation";

/** Shape returned by every form-style Server Action (used with useActionState). */
export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  /** Echoed back so a failed submit does not wipe what the user typed (never passwords). */
  values?: Record<string, string>;
};
