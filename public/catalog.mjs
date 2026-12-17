const api = 'https://api.tcgdex.net/v2';
const get = async (url, timeout = 25000) => {
  const response = await fetch(url, {signal: AbortSignal.timeout(timeout)});
  if (!response.ok) throw new Error('No se pudo cargar ' + url);
  return response.json();
};

export async function cardPreview(id) {
  const path = '/cards/' + encodeURIComponent(id);
  const [english, spanish, portuguese] = await Promise.allSettled([
    get(api + '/en' + path, 8000),
    get(api + '/es' + path, 8000),
    get(api + '/pt' + path, 8000)
  ]);
  const es = spanish.status === 'fulfilled' ? spanish.value : undefined;
  const pt = portuguese.status === 'fulfilled' ? portuguese.value : undefined;
  if (english.status === 'fulfilled') {
    return {...english.value, es, pt};
  }
  if (spanish.status === 'fulfilled') return {...spanish.value, es, pt};
  if (portuguese.status === 'fulfilled') return {...portuguese.value, pt};
}

export async function catalog() {
  const {cards, pocketPrefixes, missing} = await get('./catalog-index.json?v=2', 8000);
  return {
    cards: new Map(cards.map(card => [card.id, card])),
    isPocket: id => pocketPrefixes.some(prefix => id.startsWith(prefix)),
    missing
  };
}

// Portuguese (pt) is the printed TCG catalogue. The pt-br feed primarily covers Pocket.
// Match by exact printing ID; never substitute a similarly named card or alter legality.
export async function enrichPortugueseCards(cards) {
  try {
    const portuguese = await get(api + '/pt/cards', 14000);
    if (!Array.isArray(portuguese)) return 0;
    let found = 0;
    for (const printed of portuguese) {
      const card = cards.get(printed.id);
      if (!card || !printed.name) continue;
      card.pt = {id:printed.id, name:printed.name, image:printed.image};
      found++;
    }
    return found;
  } catch {
    // TCGdex is optional; the catalog still works with Spanish and English fallbacks.
    return 0;
  }
}
