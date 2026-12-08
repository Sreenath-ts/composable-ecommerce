import { z } from 'zod';

const MIN_PASSWORD_LENGTH = 8;
// bcrypt ignores bytes after 72, so a longer password would be silently truncated.
const BCRYPT_MAX_BYTES = 72;

export const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= BCRYPT_MAX_BYTES, {
      message: `password must be at most ${BCRYPT_MAX_BYTES} bytes`,
    }),
});

export type CredentialsInput = z.infer<typeof credentialsSchema>;
