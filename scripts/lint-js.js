import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const SCAN_TARGETS = ['server.js', 'vite.config.js', 'server', 'src'];

function collectFiles(targetPath, acc = []) {
  if (!fs.existsSync(targetPath)) return acc;
  const stat = fs.statSync(targetPath);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(targetPath)) {
      if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue;
      collectFiles(path.join(targetPath, entry), acc);
    }
  } else {
    acc.push(targetPath);
  }
  return acc;
}

const files = SCAN_TARGETS.flatMap((t) => collectFiles(path.join(ROOT, t)));
let hasErrors = false;

for (const file of files) {
  const rel = path.relative(ROOT, file);
  if (file.endsWith('.ts') || file.endsWith('.tsx')) {
    console.error(`TypeScript file still present: ${rel}`);
    hasErrors = true;
    continue;
  }
  if (!file.endsWith('.js') && !file.endsWith('.jsx')) continue;

  const code = fs.readFileSync(file, 'utf8');
  const loader = file.endsWith('.jsx') ? 'jsx' : 'js';
  try {
    esbuild.transformSync(code, {
      loader,
      sourcefile: rel,
      format: 'esm',
    });
  } catch (err) {
    console.error(`Syntax error in ${rel}:`, err.message);
    hasErrors = true;
  }
}

if (hasErrors) {
  process.exit(1);
}

console.log(`Validated ${files.filter((f) => f.endsWith('.js') || f.endsWith('.jsx')).length} pure JavaScript files.`);
