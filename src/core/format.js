// Horário de Brasília: deslocamento fixo, porque o país não tem horário de verão.
const OFFSET_MS = 3 * 60 * 60 * 1000;
const localIso = (utc) => new Date(Date.parse(utc) - OFFSET_MS).toISOString();

export const toApiDate = (utc) => `${localIso(utc).slice(0, 19)}-03:00`;
export const toInputDate = (utc) => localIso(utc).slice(0, 16);

export function formatDate(utc) {
  const [, year, month, day, time] = /^(\d+)-(\d+)-(\d+)T(\d+:\d+)/.exec(localIso(utc));
  return `${day}/${month}/${year} às ${time}`;
}

// 'AAAA-MM-DDTHH:MM' no horário de Brasília para ISO em UTC; null se a data não existe.
export function parseInputDate(text) {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::\d{2})?$/.exec((text ?? '').trim());
  if (!match) return null;
  const asUtc = Date.parse(`${match[1]}:00Z`);
  if (Number.isNaN(asUtc) || new Date(asUtc).toISOString().slice(0, 16) !== match[1]) return null;
  return new Date(asUtc + OFFSET_MS).toISOString();
}

// Espaço comum depois de R$, e não o espaço especial do Intl.
export function formatMoney(cents) {
  const reais = String(Math.trunc(cents / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  return `R$ ${reais},${String(cents % 100).padStart(2, '0')}`;
}

export const toInputMoney = (cents) => `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, '0')}`;

// Aceita 100, 100,00, 100.00 e 1.000,00. Devolve centavos ou null.
export function parseMoney(text) {
  const value = (text ?? '').trim().replace(/^R\$\s*/, '');
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d{1,2})?$/.test(value)) return toCents(value.replaceAll('.', '').replace(',', '.'));
  if (/^\d+([.,]\d{1,2})?$/.test(value)) return toCents(value.replace(',', '.'));
  return null;
}

function toCents(decimal) {
  const [reais, cents = ''] = decimal.split('.');
  return Number(reais) * 100 + Number(cents.padEnd(2, '0'));
}
