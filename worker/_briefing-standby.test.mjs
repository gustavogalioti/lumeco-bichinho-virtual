// Stand-by do resumo matinal: mem.config.briefingAtivo === false já parava o
// ENVIO AUTOMÁTICO pelo cron (deveDispararBriefing, ver _f2-3b-briefing.test.mjs),
// mas o caminho de "bom dia"/"boa tarde" NA CONVERSA nunca checava essa config —
// o resumo do dia continuava saindo sozinho em qualquer saudação, mesmo com o
// interruptor desligado. Este teste cobre o conserto: os dois caminhos agora
// respeitam o MESMO interruptor (nenhum código removido, só uma checagem a mais).
import assert from "node:assert/strict";
import worker from "./index.js";

function fakeCtx() {
  return { waitUntil: () => {} };
}

function makeMockKv() {
  const store = new Map();
  return { get: async (k) => (store.has(k) ? store.get(k) : null), put: async (k, v) => { store.set(k, v); } };
}

async function rodarSaudacao({ briefingAtivo }) {
  let capturedSystemPrompt = null;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("action=jarbas_memory")) {
      return { ok: true, json: async () => ({ data: { config: briefingAtivo === undefined ? {} : { briefingAtivo } } }) };
    }
    if (u.includes("action=agenda")) return { ok: true, json: async () => ({ texto: "Agenda de hoje: 10:00 Reunião importante." }) };
    if (u.includes("action=tasks")) return { ok: true, json: async () => ({ texto: "- Comprar tinta" }) };
    if (u.includes("action=mudancas")) {
      return {
        ok: true,
        json: async () => ({
          tarefas: { itens: [{ id: "t1", titulo: "Comprar tinta", status: "now", hash: "h1" }] },
          contas: { itens: [] }, agenda: { itens: [] }, ideias: { itens: [] }, lembretes: { itens: [] }, listas: { itens: [] }, diario: { itens: [] }, recados: { itens: [] },
        }),
      };
    }
    if (u.includes("groq.com") || u.includes("openai.com")) {
      capturedSystemPrompt = JSON.parse(opts.body).messages[0].content;
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"emotion":"feliz","reply":"Bom dia!"}' } }] }) };
    }
    return { ok: true, json: async () => ({}) };
  };
  try {
    const env = { GROQ_API_KEY: "fake", PAINEL_API_KEY: "chave-painel", COMPANION_KV: makeMockKv() };
    const ctx = fakeCtx();
    const req = { method: "POST", json: async () => ({ mode: "companion", messages: [{ role: "user", content: "bom dia" }], companionState: {} }) };
    const resp = await worker.fetch(req, env, ctx);
    assert.equal(resp.status, 200);
    return capturedSystemPrompt;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

{
  const prompt = await rodarSaudacao({ briefingAtivo: undefined }); // sem config explícita -> padrão ativo
  assert.ok(prompt.includes("Dados de hoje pra você narrar"), "briefingAtivo padrão (ativo) -> conta o dia na saudação, como sempre");
}
console.log("saudação com briefing ativo (padrão): conta o dia, comportamento preservado: OK");

{
  const prompt = await rodarSaudacao({ briefingAtivo: false });
  assert.ok(!prompt.includes("Dados de hoje pra você narrar"), "briefingAtivo:false -> NUNCA conta o dia na saudação (stand-by completo)");
  assert.ok(!prompt.includes("Comprar tinta") && !prompt.includes("Reunião importante"), "com o interruptor desligado, nem busca os dados do dia (gatherDayData nunca roda)");
}
console.log("saudação com briefing em stand-by (briefingAtivo:false): nunca conta o dia, nem busca os dados: OK");

{
  const prompt = await rodarSaudacao({ briefingAtivo: true });
  assert.ok(prompt.includes("Dados de hoje pra você narrar"), "briefingAtivo:true explícito -> continua contando o dia normalmente");
}
console.log("saudação com briefing explicitamente ativo: comportamento preservado: OK");

console.log("_briefing-standby.test.mjs: todos os testes passaram");
