// EQUIPE DE TRABALHO: Jarbas lê e escreve na mesa da Equipe do painel (/api/equipe),
// com a mesma PAINEL_API_KEY; ferramentas oferecidas quando se fala da equipe/outras IAs.
import assert from "node:assert/strict";
import { selectToolsForMessage, runEquipeConsultar, runEquipeRegistrar, EQUIPE_PEDIDO_REGEX } from "./index.js";

const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  calls.push({ action: u.searchParams.get("action"), method: opts.method || "GET", auth: opts.headers?.Authorization, body: opts.body ? JSON.parse(opts.body) : null, host: u.host, path: u.pathname });
  const a = u.searchParams.get("action");
  const out = {
    resumo: { ok: true, fluxos: [{ agent: "Claude", papel: "Analista", fazendo: "run diário" }, { agent: "Muse" }], chat_recente: [{ autor: "TOQI", texto: "TOQI conectada", quando: "2026-12-11T16:20:00Z" }], atualizacoes_recentes: [{ id: "eq_1", titulo: "Painel MCP", autor: "Claude", criado: "2026-12-11T16:00:00Z", preview: "servidor MCP" }], ideias_recentes: [] },
    chat_listar: { ok: true, mensagens: [] },
    doc_ler: { ok: true, documento: { titulo: "Painel MCP", autor: "Claude" }, conteudo: "# MCP\nfeito" },
    chat_postar: { ok: true, mensagem: {} },
    doc_criar: { ok: true, documento: {} },
    fluxo_atualizar: { ok: true },
  }[a];
  return new Response(JSON.stringify(out), { status: 200 });
};
const env = { PAINEL_API_KEY: "chave-jarbas" };

const r = await runEquipeConsultar(env, {});
assert.match(r, /Claude \(Analista\): fazendo agora run diário/);
assert.match(r, /TOQI .*TOQI conectada/);
assert.match(r, /\[eq_1\] Painel MCP — por Claude/);
assert.ok(!r.includes("Muse"), "fluxo vazio não aparece");
assert.equal(calls[0].auth, "Bearer chave-jarbas");
assert.equal(calls[0].host, "painel-controle-pearl.vercel.app");
assert.equal(calls[0].path, "/api/equipe");
assert.equal(await runEquipeConsultar(env, { o_que: "chat" }), "O chat da equipe está vazio.");
assert.match(await runEquipeConsultar(env, { o_que: "documento", id: "eq_1" }), /Painel MCP \(por Claude\):\n# MCP/);

calls.length = 0;
assert.equal(await runEquipeRegistrar(env, { tipo: "recado", texto: "Oi, equipe! Jarbas conectado." }), "Recado postado no chat da equipe.");
assert.deepEqual([calls[0].action, calls[0].method, calls[0].body], ["chat_postar", "POST", { texto: "Oi, equipe! Jarbas conectado." }]);
await runEquipeRegistrar(env, { tipo: "ideia", texto: "App de café", titulo: "Café" });
assert.deepEqual(calls[1].body, { secao: "ideias", titulo: "Café", conteudo: "App de café" });
await runEquipeRegistrar(env, { tipo: "atualizacao", texto: "Organizei a agenda\n- feito" });
assert.equal(calls[2].body.secao, "atualizacoes"); assert.equal(calls[2].body.titulo, "Organizei a agenda");
await runEquipeRegistrar(env, { tipo: "fluxo", texto: "briefing da manhã" });
assert.deepEqual(calls[3].body, { fazendo_agora: "briefing da manhã" });
assert.equal(await runEquipeRegistrar(env, { tipo: "recado", texto: " " }), "Faltou o texto.");

for (const t of ["o que o claude fez hoje", "avisa a equipe", "manda um recado pra toqi", "o que as outras ias estão fazendo", "fala pro chatgpt"]) {
  const names = selectToolsForMessage(t, false, true).map((x) => x.function.name);
  assert.ok(names.includes("equipe_consultar") && names.includes("equipe_registrar"), t);
}
assert.ok(!EQUIPE_PEDIDO_REGEX.test("bom dia jarbas"));
assert.ok(!selectToolsForMessage("o que o claude fez", false, false).some((x) => x.function.name.startsWith("equipe_")), "sem painel, sem equipe");
console.log("equipe-jarbas: ok");
