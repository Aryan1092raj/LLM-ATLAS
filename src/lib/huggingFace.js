/** Model page on Hugging Face. `repo` is "owner/name". */
export const huggingFaceUrl = (repo) => `https://huggingface.co/${repo.split("/").map(encodeURIComponent).join("/")}`;

/** Page that lists every file of the model, each with a download button. */
export const huggingFaceFilesUrl = (repo) => `${huggingFaceUrl(repo)}/tree/main`;
