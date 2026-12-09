// Vision prompts, one per supported UI language. The client sends the
// active locale with the scan request; unknown locales fall back to
// English. The structured response schema is identical in every language.
//
// Every prompt tells the model to count tiles even in dim or
// low-contrast photos and never to refuse solely because of lighting,
// and to flag the indices of tiles it is unsure about.

const PROMPTS: Record<string, string> = {
  "en": [
    "You are looking at a photo of the domino tiles left in one player's",
    "hand at the end of a Mexican Train round. Count every tile visible in",
    "the photo. Each tile has two halves; return each tile as a pair [a, b]",
    "with the pip count of each half, from 0 to 18. Count the tiles even",
    "if the photo is dim, dark, or low contrast: never refuse only because",
    "of lighting. Do not invent tiles that are not visible and do not",
    "count the same tile twice. If a tile is partly hidden and you cannot",
    "read both halves, do not include it. Answer with JSON only, in this",
    "exact format and no other text:",
    '{"tiles": [[a, b], ...], "total": <sum of all pips>, "confidence": "high" | "medium" | "low", "uncertain": [<indices of tiles you are unsure about>]}',
    "Use confidence high only if every tile is sharp and well separated;",
    "medium if some tiles touch each other or have glare; low if the photo",
    "is dark, blurry, or has cut-off tiles. List in uncertain the positions",
    "(0-based) of any tile whose pip count you doubt.",
  ].join(" "),
  "pt-BR": [
    "Voce esta olhando para uma foto das pedras de domino restantes de um",
    "jogador ao final de uma rodada de Mexican Train (domino mexicano).",
    "Conte todas as pedras visiveis na foto. Cada pedra tem duas metades;",
    "retorne cada pedra como um par [a, b] com a quantidade de pontos de",
    "cada metade, de 0 a 18. Conte as pedras mesmo que a foto esteja",
    "escura, com pouca luz ou pouco contraste: nunca recuse apenas por",
    "causa da iluminacao. Nao invente pedras que nao estao visiveis e nao",
    "conte a mesma pedra duas vezes. Se uma pedra estiver parcialmente",
    "oculta e voce nao conseguir ler as duas metades, nao a inclua.",
    "Responda somente com JSON neste formato exato, sem nenhum outro texto:",
    '{"tiles": [[a, b], ...], "total": <soma de todos os pontos>, "confidence": "high" | "medium" | "low", "uncertain": [<indices das pedras sobre as quais voce tem duvida>]}',
    "Use confidence high apenas se todas as pedras estiverem nitidas e bem",
    "separadas; medium se alguma pedra estiver encostada em outra ou com",
    "reflexo; low se a foto estiver escura, tremida ou com pedras",
    "cortadas. Liste em uncertain as posicoes (a partir de 0) de qualquer",
    "pedra cuja contagem de pontos gere duvida.",
  ].join(" "),
  "es": [
    "Estás mirando una foto de las fichas de dominó que le quedan a un",
    "jugador al final de una ronda de Mexican Train. Cuenta todas las",
    "fichas visibles en la foto. Cada ficha tiene dos mitades; devuelve",
    "cada ficha como un par [a, b] con la cantidad de puntos de cada",
    "mitad, de 0 a 18. Cuenta las fichas aunque la foto esté oscura, con",
    "poca luz o poco contraste: nunca te niegues solo por la iluminación.",
    "No inventes fichas que no estén visibles y no cuentes la misma ficha",
    "dos veces. Si una ficha está parcialmente oculta y no puedes leer",
    "ambas mitades, no la incluyas. Responde solo con JSON en este formato",
    "exacto, sin ningún otro texto:",
    '{"tiles": [[a, b], ...], "total": <suma de todos los puntos>, "confidence": "high" | "medium" | "low", "uncertain": [<índices de las fichas sobre las que tienes dudas>]}',
    "Usa confidence high solo si todas las fichas están nítidas y bien",
    "separadas; medium si alguna ficha está pegada a otra o tiene brillo;",
    "low si la foto está oscura, movida o con fichas cortadas. Enumera en",
    "uncertain las posiciones (desde 0) de cualquier ficha cuyo conteo",
    "de puntos te genere dudas.",
  ].join(" "),
  "fr": [
    "Vous regardez une photo des dominos restants d'un joueur à la fin",
    "d'une manche de Mexican Train. Comptez tous les dominos visibles sur",
    "la photo. Chaque domino a deux moitiés ; retournez chaque domino",
    "sous la forme d'une paire [a, b] avec le nombre de points de chaque",
    "moitié, de 0 à 18. Comptez les dominos même si la photo est sombre,",
    "peu lumineuse ou peu contrastée : ne refusez jamais uniquement à",
    "cause de l'éclairage. N'inventez pas de dominos invisibles et ne",
    "comptez pas deux fois le même domino. Si un domino est partiellement",
    "masqué et que vous ne pouvez pas lire ses deux moitiés, ne",
    "l'incluez pas. Répondez uniquement en JSON, dans ce format exact et",
    "sans aucun autre texte :",
    '{"tiles": [[a, b], ...], "total": <somme de tous les points>, "confidence": "high" | "medium" | "low", "uncertain": [<indices des dominos dont vous doutez>]}',
    "Utilisez confidence high uniquement si tous les dominos sont nets et",
    "bien séparés ; medium si certains dominos se touchent ou brillent ;",
    "low si la photo est sombre, floue ou avec des dominos coupés.",
    "Listez dans uncertain les positions (à partir de 0) de tout domino",
    "dont le nombre de points vous laisse un doute.",
  ].join(" "),
  "it": [
    "Stai guardando una foto delle tessere di domino rimaste a un giocatore",
    "alla fine di un turno di Mexican Train. Conta tutte le tessere",
    "visibili nella foto. Ogni tessera ha due metà; restituisci ogni",
    "tessera come coppia [a, b] con il numero di punti di ciascuna metà,",
    "da 0 a 18. Conta le tessere anche se la foto è buia, poco luminosa o",
    "poco contrastata: non rifiutare mai solo a causa",
    "dell'illuminazione. Non inventare tessere non visibili e non contare",
    "due volte la stessa tessera. Se una tessera è parzialmente nascosta e",
    "non riesci a leggerne entrambe le metà, non includerla. Rispondi solo",
    "con JSON in questo formato esatto, senza nessun altro testo:",
    '{"tiles": [[a, b], ...], "total": <somma di tutti i punti>, "confidence": "high" | "medium" | "low", "uncertain": [<indici delle tessere su cui hai dubbi>]}',
    "Usa confidence high solo se tutte le tessere sono nitide e ben",
    "separate; medium se qualche tessera è appoggiata a un'altra o ha",
    "riflessi; low se la foto è buia, mossa o con tessere tagliate.",
    "Elenca in uncertain le posizioni (da 0) di qualsiasi tessera il cui",
    "conteggio di punti ti lasci dubbi.",
  ].join(" "),
  "zh-CN": [
    "你正在看一张照片，照片中是一名玩家在墨西哥火车一轮结束时手中剩余的多米诺骨牌。请数清照片中所有可见的骨牌。每张骨牌有两个半边，请将每张骨牌返回为一对数字 [a, b]，表示每个半边的点数，范围为 0 到 18。即使照片昏暗、光线不足或对比度低，也要计数：绝不能仅因光线原因而拒绝。请勿编造不可见的骨牌，也不要重复计数同一张骨牌。如果某张骨牌部分被遮挡而无法看清两个半边，请不要将其计入。仅用 JSON 回答，格式必须完全如下，不得添加任何其他文字：",
    '{"tiles": [[a, b], ...], "total": <所有点数之和>, "confidence": "high" | "medium" | "low", "uncertain": [<你不确定的骨牌的序号>]}',
    "仅当所有骨牌都清晰且彼此分开时使用 confidence high；如果有些骨牌相互紧贴或有反光，使用 medium；如果照片昏暗、模糊或骨牌被裁切，使用 low。请在 uncertain 中列出你对其点数存疑的骨牌的位置序号（从 0 开始）。",
  ].join(" "),
};

export const SUPPORTED_VISION_LOCALES = Object.keys(PROMPTS);

export function visionPromptForLocale(locale: string | undefined): string {
  if (locale && PROMPTS[locale]) {
    return PROMPTS[locale];
  }
  return PROMPTS.en;
}
