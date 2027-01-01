import "reactflow/dist/style.css";
import ParametricArchitecture from "./ParametricArchitecture";

const REGISTRY = {
  ParametricArchitecture: () => Promise.resolve({ default: ParametricArchitecture }),
  Claude2: () => import("./Claude2"),
  Claude35Haiku: () => import("./Claude35Haiku"),
  Claude3Haiku: () => import("./Claude3Haiku"),
  Claude3Opus: () => import("./Claude3Opus"),
  Claude3Sonnet: () => import("./Claude3Sonnet"),
  CodeQwenArchitecture: () => import("./CodeQwenArchitecture"),
  Dalle3Architecture: () => import("./Dalle3Architecture"),
  "DeepSeek-R1": () => import("./DeepSeek-R1"),
  "DeepSeek-V3": () => import("./DeepSeek-V3"),
  DeepSeekCoderV2Architecture: () => import("./DeepSeekCoderV2Architecture"),
  EmbeddingModelsArchitecture: () => import("./EmbeddingModelsArchitecture"),
  Falcon180BArchitecture: () => import("./Falcon180BArchitecture"),
  Falcon3_10B_BaseArchitecture: () => import("./Falcon3_10B_BaseArchitecture"),
  Falcon3_1B_BaseArchitecture: () => import("./Falcon3_1B_BaseArchitecture"),
  Falcon3_3B_BaseArchitecture: () => import("./Falcon3_3B_BaseArchitecture"),
  Falcon3_7B_BaseArchitecture: () => import("./Falcon3_7B_BaseArchitecture"),
  Falcon3_Mamba_7BArchitecture: () => import("./Falcon3_Mamba_7BArchitecture"),
  Falcon40BArchitecture: () => import("./Falcon40BArchitecture"),
  Falcon7BArchitecture: () => import("./Falcon7BArchitecture"),
  "GPT-1": () => import("./GPT-1"),
  "GPT-2": () => import("./GPT-2"),
  "GPT-3.5": () => import("./GPT-3.5"),
  "GPT-3": () => import("./GPT-3"),
  "GPT-4Architecture": () => import("./GPT-4Architecture"),
  "GPT-4o": () => import("./GPT-4o"),
  "GPT-o1-mini": () => import("./GPT-o1-mini"),
  "GPT-o1-preview": () => import("./GPT-o1-preview"),
  Gemini: () => import("./Gemini"),
  Gemini15Architecture: () => import("./Gemini15Architecture"),
  GeminiBaseArchitecture: () => import("./GeminiBaseArchitecture"),
  GeminiNano1Architecture: () => import("./GeminiNano1Architecture"),
  GeminiUltraArchitecture: () => import("./GeminiUltraArchitecture"),
  JanusProArchitecture: () => import("./JanusProArchitecture"),
  Llama: () => import("./Llama"),
  Llama2: () => import("./Llama2"),
  LlamaInstructArchitecture: () => import("./LlamaInstructArchitecture"),
  MathQwenArchitecture: () => import("./MathQwenArchitecture"),
  Qwen: () => import("./Qwen"),
  QwenChatArchitecture: () => import("./QwenChatArchitecture"),
  SoraArchitecture: () => import("./SoraArchitecture"),
  WhisperArchitecture: () => import("./WhisperArchitecture"),
};

const cache = new Map();

// Only models whose published design the drawing was made for. A similar name is not evidence of the same internals.
const DIAGRAMS = {
  "gpt2-xl": "GPT-2",
  "deepseek-v3": "DeepSeek-V3",
  "deepseek-chat-v3-0324": "DeepSeek-V3",
  "deepseek-r1": "DeepSeek-R1",
  "deepseek-r1-0528": "DeepSeek-R1",
  "falcon-7b": "Falcon7BArchitecture",
  "falcon-7b-instruct": "Falcon7BArchitecture",
  "falcon-40b": "Falcon40BArchitecture",
  "falcon-40b-instruct": "Falcon40BArchitecture",
  "falcon-180b": "Falcon180BArchitecture",
  "falcon3-1b-base": "Falcon3_1B_BaseArchitecture",
  "falcon3-3b-base": "Falcon3_3B_BaseArchitecture",
  "falcon3-7b-base": "Falcon3_7B_BaseArchitecture",
  "falcon3-10b-base": "Falcon3_10B_BaseArchitecture",
  "falcon3-mamba-7b-base": "Falcon3_Mamba_7BArchitecture",
};

export function resolveDiagramKey(modelOrName) {
  const id = typeof modelOrName === "string" ? modelOrName : modelOrName?.id || "";
  const key = id.toLowerCase().split("/").pop();
  return Object.hasOwn(DIAGRAMS, key) ? DIAGRAMS[key] : "ParametricArchitecture";
}

/** Closed designs are not public, and the parametric drawing is the same for every model. */
export const hasOwnDiagram = (model) =>
  model.architecture_specs?.disclosure === "open_weight" &&
  model.family !== "unknown" &&
  resolveDiagramKey(model) !== "ParametricArchitecture";

export default async function getDiagramComponent(modelOrName) {
  const key = resolveDiagramKey(modelOrName);
  if (cache.has(key)) return cache.get(key);

  const loader = REGISTRY[key];
  if (!loader) {
    // If not found in registry, default to ParametricArchitecture
    cache.set(key, ParametricArchitecture);
    return ParametricArchitecture;
  }

  try {
    const mod = await loader();
    const comp = mod.default || mod[Object.keys(mod)[0]];
    cache.set(key, comp || ParametricArchitecture);
    return comp || ParametricArchitecture;
  } catch (e) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`Diagram load failed for key ${key}:`, e?.message);
    }
    cache.set(key, ParametricArchitecture);
    return ParametricArchitecture;
  }
}