// Writes the licences of everything bundled into the site to dist/third-party-licenses.txt.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folders = execSync('npm ls --omit=dev --all --parseable', { encoding: 'utf8' }).trim().split('\n').slice(1);
const sections = [...new Set(folders)].sort().map((folder) => {
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  const files = readdirSync(folder).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f));
  const text = files.map((f) => readFileSync(join(folder, f), 'utf8').trim()).join('\n\n');
  const source = pkg.repository?.url ?? pkg.repository ?? pkg.homepage ?? '';
  return `${pkg.name} ${pkg.version} (${pkg.license})\n${source}\n\n${text}`;
});
writeFileSync('dist/third-party-licenses.txt', sections.join(`\n\n${'-'.repeat(70)}\n\n`) + '\n');
console.log(`Licences for ${sections.length} packages written.`);
