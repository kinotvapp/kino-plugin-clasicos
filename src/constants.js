export const REPO_RAW = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog";
export const MANIFEST_URL = `${REPO_RAW}/manifest.json`;
export const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
export const UA = "KinoClasicos/1.0 (https://github.com/kinotvapp/kino-plugin-clasicos)"; // Wikimedia's API policy asks for a telling User-Agent
/** storage keys: cat1 = sha of the catalog in kino.catalog; cat1p = import in progress; cat1j = Kino's import job; cat1t = last manifest check; cat1s = summary */
export const K = { sha: "cat1", part: "cat1p", job: "cat1j", checked: "cat1t", summary: "cat1s" };
export const BATCH = 500; // kino.catalog.upsert's most per call
export const BUDGET_MS = 15000; // a call stays under Kino's 20 s
export const RECHECK_MS = 6 * 3600 * 1000;
