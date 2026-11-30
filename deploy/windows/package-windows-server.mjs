import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const repoRoot = resolve(import.meta.dirname, '..', '..');
const outRoot = resolve(repoRoot, 'workspace', 'dist-windows', 'SparkField-Server-Windows');

rmSync(outRoot, { recursive: true, force: true });
mkdirSync(outRoot, { recursive: true });

const copyList = [
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
  'content',
  'packages',
  'apps/server',
  'apps/client/dist',
  'deploy/windows',
];

for (const rel of copyList) {
  const src = resolve(repoRoot, rel);
  const dst = resolve(outRoot, rel);
  if (!existsSync(src)) {
    throw new Error(`Missing required path for Windows server bundle: ${rel} (run pnpm --filter @app/client build first)`);
  }
  mkdirSync(resolve(dst, '..'), { recursive: true });
  cpSync(src, dst, {
    recursive: true,
    filter: (p) => !p.includes('node_modules') && !p.endsWith('.DS_Store') && !p.endsWith('/.env'),
  });
}

writeFileSync(
  resolve(outRoot, 'QUICKSTART.txt'),
  [
    'SparkField Windows Public Server Bundle',
    '1. Install Node.js 22 LTS & PostgreSQL 17 for Windows, create database: beyond_light_cone',
    '2. Edit deploy/windows/.env (copy from server.env.example) with your DATABASE_URL & public IP',
    '3. Right-click PowerShell (Admin) and run: .\\deploy\\windows\\setup-windows-server.ps1',
    '4. Test foreground launch: .\\deploy\\windows\\start-windows-server.bat',
    '5. Register auto-start background service: .\\deploy\\windows\\install-windows-service.ps1',
    '6. Verify health: http://<YOUR_PUBLIC_IP>:3001/api/health',
  ].join('\r\n') + '\r\n',
  'utf8',
);

console.log(`Built Windows server deployment bundle at: ${outRoot}`);
