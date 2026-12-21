export const CONTACT_LIMITS: {
  readonly nameMin: number;
  readonly nameMax: number;
  readonly messageMin: number;
  readonly messageMax: number;
  readonly emailMax: number;
  readonly minElapsedMs: number;
  readonly maxElapsedMs: number;
};

export const CONTACT_TOPICS: readonly string[];

export interface ContactValue {
  name: string;
  email: string;
  topic: string;
  message: string;
}

export interface ContactValidation {
  ok: boolean;
  spam: boolean;
  errors: Record<string, string>;
  value: ContactValue;
}

export function validateContact(
  input: unknown,
  options?: { checkSpam?: boolean },
): ContactValidation;
