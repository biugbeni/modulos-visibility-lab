import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = JSON.parse(
  readFileSync(
    new URL("../n8n/modulos-benchmark.workflow.json", import.meta.url),
    "utf8",
  ),
);
const node = (name) => workflow.nodes.find((item) => item.name === name);

test("n8n workflow expands jobs and links OpenRouter results to callbacks", () => {
  assert.equal(node("Start benchmark").parameters.authentication, "none");
  assert.equal(
    node("Ask OpenRouter").type,
    "@n8n/n8n-nodes-langchain.chainLlm",
  );
  assert.equal(
    node("OpenRouter Chat Model").type,
    "@n8n/n8n-nodes-langchain.lmChatOpenRouter",
  );
  assert.equal(
    node("OpenRouter Chat Model").parameters.model,
    "={{ $json.model_id }}",
  );
  assert.equal(node("One job at a time").parameters.batchSize, 1);
  assert.equal(
    workflow.connections["OpenRouter Chat Model"].ai_languageModel[0][0].node,
    "Ask OpenRouter",
  );
  assert.equal(node("Store response").parameters.method, "POST");
  assert.equal(node("Store response").parameters.authentication, "none");
  assert.match(node("Store response").parameters.jsonBody, /callback_token/);
  const payload = {
    run_id: "run-1",
    callback_token: "a".repeat(64),
    callback_url: "https://example.com/api/ingest",
    jobs: [
      {
        prompt_id: "prompt-1",
        prompt_text: "Which governance tools?",
        model_id: "provider/model",
        repetition: 1,
      },
    ],
  };
  const expand = new Function("$input", node("Expand jobs").parameters.jsCode);
  const jobs = expand({ first: () => ({ json: { body: payload } }) });
  assert.equal(jobs[0].json.run_id, "run-1");
  assert.equal(jobs[0].json.callback_token, payload.callback_token);
  const normalize = new Function(
    "$input",
    "$",
    node("Normalize response").parameters.jsCode,
  );
  const result = normalize(
    { item: { json: { text: "Modulos and Credo AI" } } },
    () => ({ item: jobs[0] }),
  );
  assert.equal(result.json.content, "Modulos and Credo AI");
  assert.equal(result.json.prompt_id, "prompt-1");
  assert.equal(result.json.callback_url, "https://example.com/api/ingest");
  assert.equal(result.json.callback_token, payload.callback_token);
});

test("n8n workflow normalizes API errors for separate counting", () => {
  const normalize = new Function(
    "$input",
    "$",
    node("Normalize response").parameters.jsCode,
  );
  const result = normalize(
    { item: { json: { error: "Rate limited" } } },
    () => ({
      item: {
        json: {
          run_id: "run-1",
          prompt_id: "p",
          model_id: "m",
          repetition: 1,
          callback_url: "https://example.com/api/ingest",
        },
      },
    }),
  );
  assert.equal(result.json.content, "");
  assert.equal(result.json.error, "Rate limited");
});
