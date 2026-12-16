// EQUIPE: o cron do Jarbas lê a caixa, responde uma vez e marca como lida; falha não marca.
import assert from "node:assert/strict";
import { runEquipeCaixa } from "./index.js";

let caixa, groqTexto = "Bom dia, Gustavo! Tudo certo por aqui.", groqFalha = false;
const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.host === "api.groq.com") {
    if (groqFalha) return new Response("{}", { status: 500 });
    calls.push({ llm: JSON.parse(opts.body).messages.at(-1).content });
    return new Response(JSON.stringify({ choices: [{ message: { content: groqTexto } }] }), { status: 200 });
  }
  const a = u.searchParams.get("action");
  calls.push({ a, auth: opts.headers?.Authorization, body: opts.body ? JSON.parse(opts.body) : null });
  const out = { caixa, chat_listar: { mensagens: [{ autor: "Gustavo", texto: "Bom dia time" }] }, chat_postar: { ok: true }, caixa_lida: { ok: true } }[a];
  return new Response(JSON.stringify(out), { status: 200 });
};
const env = { PAINEL_API_KEY: "chave-j", GROQ_API_KEY: "g" };

caixa = { pendentes: [{ autor: "Gustavo", texto: "Bom dia time", motivo: "geral" }], cursor: "m9" };
assert.deepEqual(await runEquipeCaixa(env), { respondidas: 1 });
assert.deepEqual(calls.filter((c) => c.a).map((c) => c.a), ["caixa", "chat_listar", "chat_postar", "caixa_lida"]);
assert.equal(calls.find((c) => c.a === "chat_postar").body.texto, "Bom dia, Gustavo! Tudo certo por aqui.");
assert.deepEqual(calls.find((c) => c.a === "caixa_lida").body, { cursor: "m9" });
assert.match(calls.find((c) => c.llm).llm, /Gustavo \(falou com todos\): Bom dia time/);
assert.equal(calls[0].auth, "Bearer chave-j");

calls.length = 0;
caixa = { pendentes: [], cursor: "m10" };
assert.deepEqual(await runEquipeCaixa(env), { respondidas: 0 });
assert.deepEqual(calls.map((c) => c.a), ["caixa", "caixa_lida"], "sem pendentes não chama o LLM nem posta");

calls.length = 0; groqTexto = "SEM_RESPOSTA";
caixa = { pendentes: [{ autor: "Claude", texto: "@Jarbas ok?", motivo: "direta" }], cursor: "m11" };
assert.deepEqual(await runEquipeCaixa(env), { respondidas: 0 });
assert.ok(!calls.some((c) => c.a === "chat_postar") && calls.some((c) => c.a === "caixa_lida"));

calls.length = 0; groqFalha = true;
await assert.rejects(runEquipeCaixa(env));
assert.ok(!calls.some((c) => c.a === "caixa_lida"), "falha do LLM: não marca como lida");
assert.deepEqual(await runEquipeCaixa({}), { respondidas: 0 }, "sem chave do painel não faz nada");
console.log("equipe-caixa: ok");
