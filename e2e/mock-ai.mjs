/**
 * Stands in for the AI during browser tests: answers Gemini requests from the
 * extension with fixed JSON, so tests need no key and no network.
 */
export const PROFILE = {
  styleName: "Sharp and simple",
  summary: "You dress in clean, dark tailoring and break it up with one bright piece. It works because the lines stay simple and the fit is close.",
  styleWords: ["tailored", "clean", "dark", "bold accent"],
  wears: ["A dark jacket over an open-collar shirt", "A bright polo with light shorts", "Black leather shoes with tailoring"],
  palette: {
    best: [{ name: "Charcoal", hex: "#3a3d45" }, { name: "Crisp white", hex: "#f5f5f2" }, { name: "Signal red", hex: "#d3313a" }, { name: "Navy", hex: "#1f2a52" }, { name: "Olive", hex: "#6b7340" }],
    avoid: [{ name: "Mustard", hex: "#c9a227" }, { name: "Pastel pink", hex: "#f3c6d0" }],
  },
  undertone: "neutral",
  likes: ["Structured shoulders", "Solid colours", "A close, clean fit", "One bright piece"],
  dislikes: ["Loud prints", "Baggy cuts"],
  frame: "Average height with broad shoulders",
  flatters: ["Jackets that end at the hip", "Straight trousers", "Open collars"],
  fits: ["Close through the shoulders", "Straight, not skinny"],
  formality: { usual: 3, range: [2, 5] },
  pieces: [
    { photo: 1, name: "Charcoal suit jacket", category: "outerwear", kind: "blazer", colors: ["grey"], hex: "#3a3d45", pattern: "solid", formality: 5 },
    { photo: 1, name: "Charcoal trousers", category: "bottom", kind: "trousers", colors: ["grey"], hex: "#3a3d45", pattern: "solid", formality: 5 },
    { photo: 1, name: "Black leather shoes", category: "footwear", kind: "shoes", colors: ["black"], hex: "#15151a", pattern: "solid", formality: 5 },
    { photo: 2, name: "Red polo", category: "top", kind: "polo", colors: ["red"], hex: "#d3313a", pattern: "solid", formality: 2 },
    { photo: 2, name: "White shorts", category: "bottom", kind: "shorts", colors: ["white"], hex: "#f5f5f2", pattern: "solid", formality: 1 },
    { photo: 3, name: "Black blazer", category: "outerwear", kind: "blazer", colors: ["black"], hex: "#1a1a1e", pattern: "textured", formality: 4 },
    // listed by the AI, but photo 3 stops at the waist: must not become a wardrobe piece
    { photo: 3, name: "Dark jeans", category: "bottom", kind: "jeans", colors: ["blue"], hex: "#1f2a52", pattern: "solid", formality: 2 },
    // a repeat of the first piece: must be dropped
    { photo: 4, name: "Charcoal suit jacket", category: "outerwear", kind: "blazer", colors: ["grey"], hex: "#3a3d45", pattern: "solid", formality: 5 },
    { photo: 4, name: "Black dress shirt", category: "top", kind: "shirt", colors: ["black"], hex: "#15151a", pattern: "solid", formality: 4 },
  ],
};

/** One rated item. `wardrobeIds` are read from the prompt so the pairing ids are real. */
const rating = (score, wardrobeIds, over = {}) => ({
  name: "Olive overshirt", category: "outerwear", colors: [{ name: "olive", hex: "#6b7340" }], formality: 3,
  styleFit: score >= 75 ? 5 : score >= 55 ? 3 : 1, shapeFit: score >= 75 ? 5 : 3,
  likesMatched: score >= 75 ? [1, 2] : [], dislikesMatched: score < 55 ? [0] : [], never: false,
  notes: { colour: "Olive is one of your best colours.", shape: "It ends at the hip, which suits your shoulders.", style: "Clean and solid, the way you like it." },
  pairsWith: wardrobeIds.slice(0, 3), wardrobeNote: "Goes over your polo and with your trousers.", occasions: ["Weekend", "Travel"],
  page: { fabric: "Cotton twill", fitType: "Regular", quality: 4, reviewSummary: "Buyers like the weight of the cloth.", sizeAdvice: "True to size.", valueNote: "Fair for the cloth." },
  ...over,
});

const reply = (obj) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: "STOP" }] }) });

/** Routes every Gemini request made in this browser to the fixed answers. `calls` collects what was asked. */
export async function mockAI(ctx, { score = 86 } = {}) {
  const calls = [];
  await ctx.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const body = route.request().postDataJSON();
    const text = (body?.contents?.[0]?.parts ?? []).map((p) => p.text ?? "").join("\n");
    const ids = [...text.matchAll(/^([\w-]{6,}): .+\((?:top|bottom|outerwear|footwear|one-piece)/gm)].map((m) => m[1]);
    if (/"pieces": up to/.test(text)) { calls.push("profile"); return route.fulfill(reply(PROFILE)); }
    if (/For each ITEM above/.test(text)) {
      const hints = [...text.matchAll(/^ITEM \d+: ([^,\n]+)/gm)].map((m) => m[1]);
      const n = hints.length;
      calls.push(`items:${n}`);
      return route.fulfill(reply({ items: Array.from({ length: n }, (_, i) => ({ i, ...rating(score - i * 6, ids, { name: hints[i] ?? `Piece ${i + 1}` }) })) }));
    }
    calls.push("item");
    const hint = text.match(/image \(([^)]+)\)\. Page:/)?.[1];
    return route.fulfill(reply(rating(score, ids, hint ? { name: hint.replace(/^Northwind Threads /, "") } : {})));
  });
  return calls;
}
