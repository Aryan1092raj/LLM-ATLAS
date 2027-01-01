import { readFile, writeFile } from "node:fs/promises";
import { defaultRegistryRows } from "../src/lib/registrySort.mjs";

const registry = JSON.parse(await readFile(new URL("../public/registry.json", import.meta.url), "utf8"));
const models = registry.models || [];
const snapshot = { total: models.length, models: defaultRegistryRows(models) };
await writeFile(new URL("../public/registry-snapshot.json", import.meta.url), `${JSON.stringify(snapshot)}\n`);
