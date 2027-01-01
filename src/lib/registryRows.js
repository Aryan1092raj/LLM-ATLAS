import { escapeHtml } from "./seo";
import { huggingFaceFilesUrl } from "./huggingFace";

const display = (value, fallback = "—") => escapeHtml(value == null || value === "" ? fallback : value.toLocaleString?.() ?? value);

export function registryRows(snapshot) {
  if (!snapshot) return "";
  const models = snapshot.models || [];
  const rows = models.map((model) => {
    const name = model.page
      ? `<a href="/model/${escapeHtml(encodeURIComponent(model.page))}">${escapeHtml(model.id)}</a>`
      : escapeHtml(model.id);
    const files = model.sources?.includes("huggingface") ? ` <a href="${escapeHtml(huggingFaceFilesUrl(model.id))}">Download files</a>` : "";
    return `<tr><td>${name}${files}</td><td>${display(model.task)}</td><td>${display(model.tier)}</td><td>${display(model.license, "Not stated")}</td><td>${display(model.downloads)}</td><td>${display(model.likes)}</td><td>${display(model.created_at)}</td></tr>`;
  }).join("");
  return `<p>Showing the first ${models.length} of ${display(snapshot.total, "0")} tracked models.</p><table><thead><tr><th>Model</th><th>Task</th><th>Group</th><th>Licence</th><th>Downloads</th><th>Likes</th><th>Created</th></tr></thead><tbody>${rows}</tbody></table>`;
}
