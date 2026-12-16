import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build as esbuild } from 'esbuild';

const rootDir = process.cwd();
const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));

const distDir = path.join(rootDir, 'dist');
const cpanelDistDir = path.join(rootDir, 'cpanel_dist');
const releaseDir = path.join(rootDir, 'cpanel_release');
const serverOutFile = path.join(rootDir, 'server.mjs');
const zipOutFile = path.join(rootDir, 'dist.zip');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('Frontend build (dist/index.html) not found. Run `npm run build` first.');
}

// 1. Clean unused chat screenshots from dist/ and mirror to cpanel_dist/
fs.rmSync(path.join(distDir, 'assets', 'aistudio'), { recursive: true, force: true });
fs.rmSync(path.join(distDir, 'src'), { recursive: true, force: true });
fs.rmSync(path.join(distDir, 'cpanel_dist'), { recursive: true, force: true });

fs.rmSync(cpanelDistDir, { recursive: true, force: true });
fs.cpSync(distDir, cpanelDistDir, { recursive: true });

// 2. Bundle server.ts + express + dotenv -> standalone server.mjs (zero node_modules needed on cPanel!)
await esbuild({
  entryPoints: [path.join(rootDir, 'server.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  external: ['vite'],
  banner: {
    js: "import { createRequire as __linkproCreateRequire } from 'node:module'; const require = __linkproCreateRequire(import.meta.url);",
  },
  outfile: serverOutFile,
  logLevel: 'info',
});

// 3. Stage crash-free cPanel release directory (standalone server.mjs requires 0 external npm installs)
fs.rmSync(releaseDir, { recursive: true, force: true });
fs.mkdirSync(releaseDir, { recursive: true });

fs.copyFileSync(serverOutFile, path.join(releaseDir, 'server.mjs'));
fs.cpSync(cpanelDistDir, path.join(releaseDir, 'cpanel_dist'), { recursive: true });

const cpanelPackageJson = {
  name: '19-20-linkpro-cpanel',
  private: true,
  version: rootPkg.version || '1.0.0',
  type: 'module',
  main: 'server.mjs',
  scripts: {
    start: 'node server.mjs',
  },
  dependencies: {},
  engines: {
    node: '>=18.0.0',
  },
};

fs.writeFileSync(
  path.join(releaseDir, 'package.json'),
  `${JSON.stringify(cpanelPackageJson, null, 2)}\n`,
  'utf-8'
);

const htaccessExample = `# Reference ONLY if your cPanel Node.js Selector doesn't auto-proxy subpaths or root:
# Normally cPanel's "Setup Node.js App" automatically creates Passenger directives in .htaccess.
# Do NOT overwrite cPanel's generated Passenger lines — only verify you don't have old static
# RewriteRule lines blocking /r/* or /api/* from reaching Node.js.
#
# Ensure:
# 1) Application startup file = server.mjs
# 2) Application root = folder containing server.mjs, package.json, cpanel_dist/
# 3) Application mode = Production
# 4) No "Run NPM Install" needed — server.mjs is standalone (zero external packages required!)
# 5) Point custom domains + Wildcard *.yourdomain.com as Addon/Alias Domain to this same app root (or proxy via Cloudflare).
`;
fs.writeFileSync(path.join(releaseDir, 'README-CPANEL.txt'), htaccessExample, 'utf-8');

// Also copy standalone server.mjs, package.json, README-CPANEL.txt, and cpanel_dist/ into dist/
// so uploading or zipping dist/ directly contains the full runnable cPanel app too.
fs.copyFileSync(serverOutFile, path.join(distDir, 'server.mjs'));
fs.writeFileSync(
  path.join(distDir, 'package.json'),
  `${JSON.stringify(cpanelPackageJson, null, 2)}\n`,
  'utf-8'
);
fs.writeFileSync(path.join(distDir, 'README-CPANEL.txt'), htaccessExample, 'utf-8');
fs.cpSync(cpanelDistDir, path.join(distDir, 'cpanel_dist'), { recursive: true });

// 4. Create clean dist.zip using python3 zipfile (works reliably across Linux containers)
if (fs.existsSync(zipOutFile)) {
  fs.rmSync(zipOutFile, { force: true });
}

const pyScript = `
import os, sys, zipfile
src = sys.argv[1]
out = sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(src):
        for fn in files:
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, src).replace(os.sep, '/')
            zf.write(full, rel)
`;

execFileSync('python3', ['-c', pyScript, releaseDir, zipOutFile], { stdio: 'inherit' });
fs.rmSync(releaseDir, { recursive: true, force: true });

const stats = fs.statSync(zipOutFile);
console.log(
  `Created slim cPanel bundle: dist.zip (${(stats.size / 1024).toFixed(1)} KB) with server.mjs, cpanel_dist/, and slim package.json, plus all-in-one dist/ folder.`
);

