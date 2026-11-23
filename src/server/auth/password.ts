import { hash, verify } from "@node-rs/argon2";

/** `Algorithm.Argon2id` from @node-rs/argon2. The package exports it as a const enum. */
const ARGON2ID = 2;

/** OWASP's recommended argon2id baseline: 19 MiB of memory, 2 iterations, 1 lane. */
const options = { algorithm: ARGON2ID, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export function hashPassword(password: string): Promise<string> {
  return hash(password, options);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/**
 * A fixed hash to verify against when no account exists, so a sign-in attempt takes the same
 * time whether or not the email is registered.
 */
let decoyHash: Promise<string> | undefined;
export function verifyAgainstDecoy(password: string): Promise<boolean> {
  decoyHash ??= hashPassword("tutorbase-decoy-password");
  return decoyHash.then((value) => verifyPassword(value, password)).then(() => false);
}
