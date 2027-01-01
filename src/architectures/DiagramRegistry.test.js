import { resolveDiagramKey } from "./DiagramRegistry";

jest.mock("reactflow/dist/style.css", () => ({}));

test.each([
  ["deepseek/deepseek-r1", "DeepSeek-R1"],
  ["tiiuae/falcon-7b-instruct", "Falcon7BArchitecture"],
  ["openai-community/gpt2-xl", "GPT-2"],
])("%s has its own drawing", (id, key) => {
  expect(resolveDiagramKey({ id })).toBe(key);
  expect(resolveDiagramKey(id)).toBe(key);
});

test.each([
  "openai/gpt-5",
  "anthropic/claude-opus-4.5",
  "google/gemma-3-27b-it",
  "qwen/qwen3-32b",
  "deepseek/deepseek-r1-distill-llama-70b",
])("%s does not borrow a drawing from a similar name", (id) => {
  expect(resolveDiagramKey({ id })).toBe("ParametricArchitecture");
});

test("handles a missing model or id", () => {
  for (const model of [null, undefined, {}]) expect(resolveDiagramKey(model)).toBe("ParametricArchitecture");
});
