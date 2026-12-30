import { providerType } from "./aiCatalog.js";

const REPLY_HEADROOM = 1000;
const IMAGE_TOKENS = 1000;
const COOLDOWN_MS = 5 * 60_000;
const HISTORY = 10;

const CODE = /```|\b(code|coding|debug|bug|stack ?trace|exception|regex|sql|api|function|typescript|javascript|python|java|react|node\.?js|html|css|php|c\+\+|golang|rust|compile|refactor|algorithm)\b|=>|<\/\w+>/i;
const COMPLEX = /\b(analy[sz]e|analysis|compare|comparison|prove|proof|calculate|solve|equation|architecture|strategy|evaluate|step[- ]by[- ]step|in[- ]depth|detailed|trade-?offs?|optimi[sz]e|research|essay)\b/i;
const LIGHT = /(^|[\s/._:-])(lite|mini|nano|tiny|small|micro|haiku|instant)([\s/._:)-]|$)/i;
const FAST = /(^|[\s/._:-])(flash|turbo|fast|air)([\s/._:)-]|$)/i;
const STRONG = /(^|[\s/._:-])(pro|opus|ultra|max|large|super|plus|sonnet|thinking|reasoner|reasoning|r1|o[134])([\s/._:)-]|$)/i;

// shortcut: keyword and length heuristics, replace with a classifier model if picks feel off.
export function classifyPrompt(prompt, purpose) {
  const text = prompt.trim();
  const code = purpose === "coding" || ((purpose === "assistant" || purpose === "vision") && CODE.test(text));
  const complex =
    code ||
    (purpose === "translation" ? text.length > 4000 : text.length > 1200 || (purpose !== "summarization" && COMPLEX.test(text)));
  return { code, complex };
}

export function neededTokens(messages) {
  return messages.reduce(
    (total, m) => total + Math.ceil(m.content.length / 4) + (m.images?.length ?? 0) * IMAGE_TOKENS,
    REPLY_HEADROOM
  );
}

function billions(model) {
  const match = `${model.metadata?.parameterSize ?? ""} ${model.modelId}`.match(/(\d+(?:\.\d+)?)\s*b\b/i);
  return match ? Number(match[1]) : null;
}

/** Rough strength from 0 (light) to 3 (strong). */
function tier(model) {
  const name = `${model.modelId} ${model.displayName}`;
  const size = billions(model);
  let value = 1.5;
  if (LIGHT.test(name) || model.modelId.endsWith("/free") || (size !== null && size < 15)) value = 0.5;
  else if (STRONG.test(name) || (size !== null && size >= 60)) value = 3;
  else if (FAST.test(name)) value = 1;
  if (model.capabilities.includes("reasoning")) value += 0.5;
  return value;
}

function price({ model, provider }) {
  if (providerType(provider.type)?.category === "local") return 0;
  const { inputPrice, outputPrice } = model.metadata ?? {};
  return Number.isFinite(inputPrice) && Number.isFinite(outputPrice) ? inputPrice + outputPrice : null;
}

/**
 * Orders candidate models best first for one request.
 * usage: recent rows, newest first.
 */
export function rankModels(candidates, { purpose, messages, prompt, usage = [], preferredId, now = Date.now() }) {
  const { code, complex } = classifyPrompt(prompt ?? messages.at(-1)?.content ?? "", purpose);
  const needed = neededTokens(messages);
  const prices = candidates.map(price).filter((p) => p !== null);
  const maxPrice = Math.max(0, ...prices);

  return candidates
    .map((target) => {
      const { model, provider } = target;
      const rows = usage
        .filter((row) => row.providerName === provider.name && row.modelName === model.displayName)
        .slice(0, HISTORY);
      const wins = rows.filter((row) => row.success);
      const window = model.contextWindow;
      const fits = !window || window >= needed;
      const strength = tier(model);
      let score = 0;

      if (complex) {
        score += strength * 1.5;
        if (code && model.capabilities.includes("coding")) score += 2;
        if (model.capabilities.includes("reasoning")) score += 1;
      } else {
        score += (3.5 - strength) * 1.2;
        const cost = price(target);
        if (cost !== null && maxPrice > 0) score += 1 - cost / maxPrice;
      }
      if (window && needed > 8000) score += Math.min(2, Math.log2(window / needed + 1) / 3);

      // Smoothed so untried models sit between proven and failing ones.
      score -= ((rows.length - wins.length + 0.5) / (rows.length + 2)) * 6;
      if (rows[0] && !rows[0].success && now - Date.parse(rows[0].createdAt) < COOLDOWN_MS) score -= 5;
      if (wins.length) {
        const avg = wins.reduce((sum, row) => sum + row.durationMs, 0) / wins.length;
        score -= Math.min(2, avg / 15_000) * (complex ? 0.5 : 1);
      }
      if (model.id === preferredId) score += 0.5;

      // Models too small for the chat rank last, largest first.
      return { target, fits, score: fits ? score : window };
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits) || b.score - a.score)
    .map((entry) => entry.target);
}
