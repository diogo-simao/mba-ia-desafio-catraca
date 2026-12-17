class Raw {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Raw) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

export function html(strings, ...values) {
  return new Raw(strings.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ''), ''));
}

const STYLE = new Raw(`
  :root { color-scheme: light; font-family: system-ui, sans-serif; line-height: 1.5; color: #1c1c1c; background: #f6f5f1; }
  body { margin: 0 auto; max-width: 56rem; padding: 1rem; }
  header, .card { background: #fff; border: 1px solid #d9d6cc; border-radius: .5rem; padding: 1rem; margin-bottom: 1rem; }
  header, nav { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
  header > a { font-weight: 700; margin-right: auto; }
  label { display: block; margin: .75rem 0; }
  input:not([type=checkbox]) { display: block; width: 100%; max-width: 24rem; box-sizing: border-box; padding: .5rem; font: inherit; }
  button { font: inherit; padding: .5rem 1rem; cursor: pointer; }
  table { border-collapse: collapse; width: 100%; } th, td { text-align: left; padding: .5rem; border-bottom: 1px solid #d9d6cc; }
  .notice { border-left: .3rem solid #22577a; } .error { border-left: .3rem solid #b3261e; }
`);

// Itens do menu por papel. Cada feature acrescenta os seus.
export const navLinks = [];

export function page(ctx, title, content, { status = 200, error } = {}) {
  const { user } = ctx;
  const flash = ctx.takeFlash?.();
  const body = html`<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | Catraca</title><style>${STYLE}</style></head>
<body>
<header>
  <a href="/">Catraca</a>
  <nav>
    ${user
      ? html`${navLinks.filter((l) => l.role === user.role).map((l) => html`<a href="${l.href}">${l.label}</a>`)}
        <span>${user.name}</span>
        <form method="post" action="/sair"><button>Sair</button></form>`
      : html`<a href="/entrar">Entrar</a><a href="/cadastro">Criar conta</a>`}
  </nav>
</header>
<main>
  ${flash && html`<p class="card notice" role="status">${flash}</p>`}
  ${error && html`<p class="card error" role="alert">${error}</p>`}
  <h1>${title}</h1>
  ${content}
</main>
</body>
</html>`;
  return { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body: String(body) };
}
