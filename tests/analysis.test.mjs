import test from "node:test";
import assert from "node:assert/strict";
import { detectMentions, summarize } from "../lib/analysis.ts";

const brands = [
  {
    id: "modulos",
    name: "Modulos",
    aliases: ["Modulos AI"],
    is_target: true,
    active: true,
  },
  {
    id: "credo",
    name: "Credo AI",
    aliases: ["CredoAI"],
    is_target: false,
    active: true,
  },
  {
    id: "ibm",
    name: "IBM watsonx.governance",
    aliases: ["watsonx.governance"],
    is_target: false,
    active: true,
  },
];

test("detects aliases once per brand in answer order without substring matches", () => {
  assert.deepEqual(
    detectMentions(
      "CredoAI and Modulos AI; Modulos. IBM watsonx.governance. notModulos",
      brands,
    ),
    [
      { brand_id: "credo", first_offset: 0, position: 1 },
      { brand_id: "modulos", first_offset: 12, position: 2 },
      { brand_id: "ibm", first_offset: 33, position: 3 },
    ],
  );
});

test("excludes failed calls from visibility denominator", () => {
  const responses = [
    { id: "a", model_id: "openai", status: "ok" },
    { id: "b", model_id: "openai", status: "ok" },
    { id: "c", model_id: "openai", status: "error" },
  ];
  const mentions = [
    { response_id: "a", brand_id: "credo", position: 1 },
    { response_id: "a", brand_id: "modulos", position: 2 },
    { response_id: "b", brand_id: "modulos", position: 1 },
  ];
  const summary = summarize(brands, responses, mentions);
  const target = summary.brands.find((brand) => brand.is_target);
  assert.equal(summary.valid, 2);
  assert.equal(summary.failed, 1);
  assert.equal(target.visibility, 1);
  assert.equal(target.share_of_voice, 2 / 3);
  assert.equal(target.first_mention_rate, 1 / 2);
  assert.equal(target.average_position, 1.5);
});
