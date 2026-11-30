import { z } from 'zod';

export const SPARKFIELD_APP_VERSION = '2.3.0';
export const SPARKFIELD_PROTOCOL_VERSION = '2.3.0';
export const SPARKFIELD_MIN_CLIENT_VERSION = '2.3.0';

export const ServerHealthResponseSchema = z.object({
  ok: z.literal(true),
  appVersion: z.string().min(1).optional(),
  protocolVersion: z.string().min(1).optional(),
  minClientVersion: z.string().min(1).optional(),
});

export type ServerHealthResponse = z.infer<typeof ServerHealthResponseSchema>;

function parseSemver(version: string): readonly [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])] as const;
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return a.localeCompare(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i]! !== pb[i]!) return pa[i]! - pb[i]!;
  }
  return 0;
}

export interface VersionCompatibilityResult {
  readonly compatible: boolean;
  readonly reason: 'ok' | 'protocol_mismatch' | 'client_too_old';
  readonly serverAppVersion: string | null;
  readonly serverProtocolVersion: string | null;
  readonly minClientVersion: string | null;
}

export function checkClientVersionCompatibility(
  health: ServerHealthResponse,
  clientAppVersion = SPARKFIELD_APP_VERSION,
  clientProtocolVersion = SPARKFIELD_PROTOCOL_VERSION,
): VersionCompatibilityResult {
  const serverAppVersion = health.appVersion ?? null;
  const serverProtocolVersion = health.protocolVersion ?? null;
  const minClientVersion = health.minClientVersion ?? null;
  if (serverProtocolVersion && serverProtocolVersion !== clientProtocolVersion) {
    return {
      compatible: false,
      reason: 'protocol_mismatch',
      serverAppVersion,
      serverProtocolVersion,
      minClientVersion,
    };
  }
  if (minClientVersion && compareSemver(clientAppVersion, minClientVersion) < 0) {
    return {
      compatible: false,
      reason: 'client_too_old',
      serverAppVersion,
      serverProtocolVersion,
      minClientVersion,
    };
  }
  return {
    compatible: true,
    reason: 'ok',
    serverAppVersion,
    serverProtocolVersion,
    minClientVersion,
  };
}
