// Confere a ligação entre PRD, contratos, relatórios e estado.
// Com --entrega, exige também todas as features concluídas.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const errors = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const ids = (text, pattern) => [...new Set(text.match(pattern) ?? [])];

const prd = readFileSync('docs/PRD.md', 'utf8');
const criteria = new Map(
  [...prd.matchAll(/^- \*\*((?:F\d\d-C\d+)|(?:[XI]-F\d\d-F\d\d))\*\* \(([^)]*)\)/gm)].map((m) => [m[1], m[2]]),
);
const features = [...prd.matchAll(/^\| (F\d\d) \| [^|]+ \| `([^`]+)` \|$/gm)].map((m) => ({ id: m[1], dir: m[2] }));
const edges = [...prd.matchAll(/^ {2}(F\d\d)(?:\[[^\]]*\])? --> (F\d\d)/gm)].map((m) => `X-${m[2]}-${m[1]}`);

check(features.length >= 5, 'O PRD precisa de pelo menos 5 features.');
check(edges.length > 0, 'O grafo do PRD não foi encontrado.');
for (const edge of edges) check(criteria.has(edge), `Dependência sem critério cross-feature: ${edge}`);
for (const id of criteria.keys()) if (id.startsWith('X-')) check(edges.includes(id), `Critério sem dependência no grafo: ${id}`);

const citedRules = [...criteria.values()].join(' ');
for (let n = 1; n <= 13; n += 1) {
  const rule = `R${String(n).padStart(2, '0')}`;
  check(citedRules.includes(rule), `Regra sem critério no PRD: ${rule}`);
}

const state = JSON.parse(readFileSync('docs/estado.json', 'utf8'));
const mapped = new Set();

for (const { id, dir } of features) {
  for (const file of ['spec.md', 'plano.md', 'contrato.md']) check(existsSync(`${dir}/${file}`), `Falta ${dir}/${file}`);
  if (!existsSync(`${dir}/contrato.md`)) continue;

  const contract = readFileSync(`${dir}/contrato.md`, 'utf8');
  const items = [...contract.matchAll(/^- \*\*(F\d\d-V\d+)\*\*/gm)].map((m) => m[1]);
  const usedItems = new Set();
  for (const [, criterion, cell] of contract.matchAll(/^\| ((?:F\d\d-C\d+)|(?:[XI]-F\d\d-F\d\d)) \| ([^|]+) \|$/gm)) {
    check(criteria.has(criterion), `${id}: o contrato cita critério que não está no PRD: ${criterion}`);
    const cited = ids(cell, /F\d\d-V\d+/g);
    check(cited.length > 0, `${id}: ${criterion} não aponta para nenhum item.`);
    for (const item of cited) { check(items.includes(item), `${id}: item inexistente: ${item}`); usedItems.add(item); }
    mapped.add(criterion);
  }
  for (const item of items) check(usedItems.has(item), `${id}: item fora do mapeamento: ${item}`);

  const entry = state.features.find((f) => f.id === id);
  check(entry, `${id} não está em docs/estado.json`);
  if (!entry) continue;
  if (process.argv.includes('--entrega')) check(entry.status === 'concluida', `${id} não está concluída.`);
  if (entry.status === 'concluida') check(entry.relatorio, `${id} está concluída sem relatório.`);
  if (!entry.relatorio) continue;

  check(existsSync(entry.relatorio), `${id}: relatório não existe: ${entry.relatorio}`);
  if (!existsSync(entry.relatorio)) continue;
  const latest = readdirSync(`${dir}/relatorios`).filter((f) => f.endsWith('.md')).sort().at(-1);
  check(entry.relatorio === `${dir}/relatorios/${latest}`, `${id}: o estado não aponta para o relatório mais recente (${latest}).`);
  if (entry.status === 'concluida') {
    const report = readFileSync(entry.relatorio, 'utf8');
    check(/^- Resultado: APROVADO\s*$/m.test(report), `${id}: o relatório mais recente não está aprovado.`);
    for (const item of items) check(new RegExp(`^\\| ${item} \\| APROVADO \\|`, 'm').test(report), `${id}: ${item} sem aprovação no relatório.`);
  }
}

for (const id of criteria.keys()) check(mapped.has(id), `Critério fora de qualquer contrato: ${id}`);

if (errors.length) {
  console.error(errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}
console.log(`${features.length} features, ${criteria.size} critérios, ${edges.length} dependências: tudo ligado.`);
