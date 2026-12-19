// Read-only. Save stdout before and after publishing with the same query set.
const queries = [
  'agenteval', 'agent evaluation', 'LLM agent testing', 'codex claude code evaluation',
  'langgraph evaluation', 'replay agent traces', 'agent consistency testing', 'verify agent citations',
];
const ranks = [];
for (const surface of ['npm', 'github']) {
  const npm = surface === 'npm';
  for (const query of npm ? ['agenteval-core', ...queries] : queries) {
    const term = encodeURIComponent(query);
    const url = npm ? 'https://registry.npmjs.org/-/v1/search?size=50&text=' + term
      : 'https://api.github.com/search/repositories?per_page=50&q=' + term;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      const names = npm ? data.objects.map(x => x.package.name) : data.items.map(x => x.full_name);
      const index = names.indexOf(npm ? 'agenteval-core' : 'lokesh75-kank/agenteval');
      ranks.push({ surface, query, rank: index === -1 ? null : index + 1, checked: names.length, url });
    } catch (error) {
      ranks.push({ surface, query, error: error.message, url });
      process.exitCode = 1;
    }
  }
}
console.log(JSON.stringify({ checkedAt: new Date().toISOString(), ranks }, null, 2));
