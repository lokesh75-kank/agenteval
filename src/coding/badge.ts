import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { html, type Report } from './report.js';

export function badgeDirectory(root: string, destination: string) {
  const path = resolve(destination);
  const absolute = join(realpathSync(dirname(path)), basename(path));
  const name = relative(realpathSync(root), absolute);
  if (name !== '..' && !name.startsWith('..' + sep)) {
    throw new Error('Choose a new badge directory outside the project.');
  }
  return absolute;
}

export function exportBadge(directory: string, report: Report, revision: string) {
  const status = report.verdict === 'passed' && report.warnings ? 'warnings' : report.verdict;
  const color = { passed: '#075d4c', failed: '#902634', unverified: '#714709', warnings: '#714709' }[status];
  const label = status + ' · ' + revision.slice(0, 8);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="234" height="22" role="img" aria-label="AgentEval ${label}">
<title>AgentEval ${label}</title>
<rect width="234" height="22" rx="3" fill="#232c36"/>
<path d="M82 0h149q3 0 3 3v16q0 3-3 3H82Z" fill="${color}"/>
<g fill="white" font-family="monospace" font-size="11" text-anchor="middle">
<text x="41" y="15">AgentEval</text><text x="158" y="15">${label}</text>
</g></svg>\n`;
  // Never replace a reviewed snapshot. Write the badge last.
  mkdirSync(directory, { mode: 0o700 });
  writeFileSync(join(directory, 'index.html'), html(report, revision), { flag: 'wx' });
  writeFileSync(join(directory, 'badge.svg'), svg, { flag: 'wx' });
}
