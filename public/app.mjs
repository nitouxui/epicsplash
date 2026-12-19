import { $, el, button } from './ui.mjs';
import { initLanguageSwitcher, t, tr, language } from './i18n.mjs?v=2';
import { catalog, cardPreview, enrichPortugueseCards } from './catalog.mjs?v=6';
import { canAdd, magikarp, normalize, species, status } from './rules.mjs';
import { connect } from './cloud.mjs?v=12';
import { galleries } from './galleries.mjs?v=2';
import { spanishImageBackups, spanishReprints } from './spanish-image-backups.mjs?v=12';

initLanguageSwitcher();
const navigation = [...document.querySelectorAll('nav a')];
const routes = navigation.map(link => link.getAttribute('href'));
const adminPage = $('administracion');
const isAdminPath = window.location.pathname === '/admin';
const pages = [...routes.map(route => $(route.slice(1))), adminPage];
let activePage;

function showPage() {
  const index = routes.indexOf(window.location.hash);
  const current = isAdminPath ? pages.indexOf(adminPage) : Math.max(0, index);
  if (current === activePage) return;
  if ($('card-detail').open) $('card-detail').close();
  if (activePage !== undefined) {
    pages[current].dataset.slide = current > activePage ? 'forward' : 'backward';
  }
  activePage = current;
  pages.forEach((page, i) => { page.hidden = i !== current; });
  const builderHome = pages[current].id === 'administracion' && $('admin-builder')
    || $('public-builder');
  builderHome.append($('deck-builder'));
  navigation.forEach((link, i) => {
    if (i === current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  window.scrollTo({top: 0, behavior: 'auto'});
}

window.addEventListener('hashchange', showPage);
document.addEventListener('epic:language-change', () => {
  if ($('language')) $('language').value = language();
  if (ready) render();
});
showPage();
if (isAdminPath) {
  for (const link of document.querySelectorAll('.top a[href^="#"]')) {
    link.setAttribute('href', '/' + link.getAttribute('href'));
  }
}

let cards = new Map();
let ready = false;
let isPocket = () => false;
let deck = {};
const draftKey = isAdminPath ? 'epic-admin-deck' : 'epic-deck';
let temporaryDeck = false;
let limit = 24;
let preparingPDF = false;
let detailCardId;
let basicWaterId;
const previews = new Map();
const cardLabelsKey = 'epic-card-labels-v1';
let cardLabels = {};
try {
  cardLabels = JSON.parse(localStorage.getItem(cardLabelsKey)) ?? {};
} catch { /* Optional storage. */ }
function cleanDeck(candidate) {
  return Object.fromEntries(Object.entries(candidate ?? {}).filter(([id, n]) =>
    /^[a-z0-9.-]+$/i.test(id) && Number.isInteger(n) && n > 0 && n <= 60 && !isPocket(id)));
}

function usesImage(source, url) {
  if (!source) return false;
  const original = new URL(source, document.baseURI).href;
  const loaded = new URL(url, document.baseURI).href;
  return loaded === original || loaded.startsWith(original + '/');
}

function imageFallbackLanguage(card, url) {
  if (!card.requestedLanguage || card.requestedLanguage === 'en') return '';
  if (card.preferredImages.some(source => usesImage(source, url))) return '';
  if (card.spanishImages.some(source => usesImage(source, url))) return 'es';
  if (usesImage(card.image, url)) return 'en';
  return '';
}

function imageOptions(card, quality) {
  return [...new Set([...(card.preferredImages ?? []), ...(card.spanishImages ?? []), card.image, card.alternateImage].filter(Boolean).flatMap(image =>
    /\.(jpg|png|webp|svg)$/i.test(image) ? [image] : [
      image + '/' + quality + '.webp',
      image + '/' + quality + '.png'
    ]))];
}

function setCardImage(image, card, quality, unavailable) {
  const options = imageOptions(card, quality);
  const attempt = () => {
    const next = options.shift();
    if (next) image.src = next;
    else {
      image.onerror = null;
      unavailable();
    }
  };
  image.onerror = attempt;
  attempt();
}

try {
  const saved = JSON.parse(localStorage.getItem(draftKey));
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    deck = cleanDeck(saved);
  }
} catch { /* Storage may be unavailable. */ }

function localized(card) {
  const requestedLanguage = $('language').value;
  const spanish = requestedLanguage === 'es';
  const portuguese = requestedLanguage === 'pt';
  const backup = requestedLanguage !== 'en' ? spanishImageBackups[card.id] : undefined;
  const [reprintId, reprintEdition] = requestedLanguage !== 'en' ? spanishReprints[card.id] ?? [] : [];
  const reprint = spanishImageBackups[reprintId];
  const alternateImage = card.key === 'water'
    ? 'https://assets.tcgdex.net/' + (portuguese ? 'pt' : spanish ? 'es' : 'en') + '/xy/xy1/134'
    : undefined;
  const spanishImages = requestedLanguage !== 'en'
    ? [card.es?.image, backup?.image, reprint?.image].filter(Boolean) : [];
  const preferredImages = portuguese
    ? [card.pt?.image, alternateImage].filter(Boolean)
    : spanish ? [...spanishImages, alternateImage].filter(Boolean) : [];
  return {
    id:card.id,
    name: (portuguese && (card.pt?.name || card.es?.name || backup?.name || reprint?.name))
      || (spanish && (card.es?.name || backup?.name || reprint?.name || (alternateImage && 'Energía Agua')))
      || card.name,
    image:card.image,
    spanish,
    spanishImages,
    preferredImages,
    requestedLanguage,
    alternateImage: spanish ? alternateImage : undefined,
    reprint,
    reprintEdition,
    source:backup?.source ?? card.source
  };
}
function imageNotice(card, url) {
  if (usesImage(card.reprint?.image, url)) return tr('Imagen de otra edición en español · {0}', card.reprintEdition);
  const fallback = imageFallbackLanguage(card, url);
  return fallback === 'es' && card.requestedLanguage === 'pt'
    ? t('Imagen en español')
    : fallback === 'en' ? t('Imagen en inglés') : '';
}

function cardCategory(card) {
  if (card.group === 'Energía') return 'Energías';
  if (['Magikarp', 'Evolución', 'Pokémon'].includes(card.group)) return 'Pokémon';
  return 'Entrenadores';
}

function renderCatalog() {
  const raw = $('search').value.trim();
  const query = normalize(raw);
  $('search-results').hidden = !query;
  if (!query) {
    $('catalog').replaceChildren();
    $('more').hidden = true;
    return;
  }
  const category = $('category').value;
  const familySearch = species.some(name => normalize(name) === query);
  const matching = [...cards.values()].filter(card => card.key !== 'water' && (!category || cardCategory(card) === category) &&
    (!familySearch || / ex$/i.test(card.name)) &&
    [card.name, card.es?.name, card.pt?.name, localized(card).name, card.id].some(value => normalize(value ?? '').includes(query)));
  $('catalog').replaceChildren(...matching.slice(0, limit).map(card => {
    const translated = localized(card);
    const tile = el('article', null, {class: 'tile'});
    const preview = button(null, () => openCardDetail(card));
    preview.className = 'tile-preview';
    preview.dataset.cardId = card.id;
    preview.setAttribute('aria-haspopup', 'dialog');
    preview.setAttribute('aria-label', tr('Ver detalle de {0} ({1})', translated.name, card.id));
    const placeholder = el('span', 'Imagen no disponible', {class: 'placeholder'});
    const image = el('img', null, {alt: '', loading: 'lazy'});
    preview.append(image);
    const summary = tr('{0} · Máx. {1}', card.id, card.max);
    const imageLabel = el('small', summary +
      (translated.requestedLanguage !== 'en' && !translated.preferredImages.length && translated.image ? ' · ' + (translated.requestedLanguage === 'pt' && translated.spanishImages.length ? t('Imagen en español') : t('Imagen en inglés')) : ''));
    image.onload = () => {
      const notice = imageNotice(translated, image.src);
      imageLabel.textContent = notice ? summary + ' · ' + notice : summary;
      if (usesImage(translated.alternateImage, image.src) &&
          !usesImage(card.es?.image, image.src) && !usesImage(card.image, image.src)) {
        image.title = t('Imagen de otra impresión de Energía Agua básica (XY1-134)');
      }
    };
    setCardImage(image, translated, 'low', () => {
      imageLabel.textContent = summary;
      image.replaceWith(placeholder);
    });
    preview.append(el('strong', translated.name), imageLabel);
    tile.append(preview, button('Añadir', () => {
      if (canAdd(deck, cards, card.id)) change(card.id, 1);
    }, !canAdd(deck, cards, card.id)));
    return tile;
  }));
  $('more').hidden = matching.length <= limit;
  if (ready && !matching.length) $('catalog').append(el('p', 'No hay cartas para esta búsqueda.'));
}

function updateCardDetail() {
  if (!$('card-detail').open) return;
  const card = cards.get(detailCardId);
  const quantity = deck[detailCardId] ?? 0;
  const allowed = canAdd(deck, cards, detailCardId);
  $('card-detail-status').textContent = tr('Copias en tu baraja: {0}{1}', quantity, allowed ? '' : t('. Los límites actuales de tu baraja impiden añadir otra.'));
  $('card-detail-add').disabled = !allowed;
}

function openCardDetail(card) {
  const dialog = $('card-detail');
  const translated = localized(card);
  const imageArea = $('card-detail-image');
  const image = el('img', null, {alt: tr('Carta de {0}', translated.name)});
  detailCardId = card.id;
  $('card-detail-title').textContent = translated.name;
  $('card-detail-meta').textContent = t(cardCategory(card)) + ' · ' + card.id + ' · ' + tr('{0} · Máx. {1}', '',card.max).replace(/^ · /,'');
  const languageNote = $('card-detail-language');
  languageNote.textContent = '';
  const showSource = source => $('card-detail-source').replaceChildren(...(source
    ? [el('a', 'Consultar la edición mostrada ↗', {href: source, target: '_blank', rel: 'noopener'})]
    : []));
  showSource(translated.source);
  image.onload = () => {
    languageNote.textContent = imageNotice(translated, image.src);
    if (usesImage(translated.reprint?.image, image.src)) showSource(translated.reprint.source);
  };
  imageArea.replaceChildren(image);
  setCardImage(image, translated, 'high', () =>
    image.replaceWith(el('span', 'Imagen no disponible', {class: 'placeholder'})));
  dialog.showModal();
  updateCardDetail();
}

$('card-detail-close').onclick = () => $('card-detail').close();
$('card-detail-add').onclick = () => {
  if (canAdd(deck, cards, detailCardId)) change(detailCardId, 1);
};
$('card-detail').addEventListener('close', () => {
  if (!$('deck-builder').closest('[hidden]')) {
    const preview = [...$('deck-builder').querySelectorAll('.tile-preview')]
      .find(button => button.dataset.cardId === detailCardId);
    preview?.focus({preventScroll: true});
  }
});

function change(id, difference) {
  deck[id] = (deck[id] ?? 0) + difference;
  if (deck[id] === 0) delete deck[id];
  render();
}

const tokenKey = draftKey + '-break-token';
const gallery = galleries({
  key: tokenKey,
  change() {
    if (!temporaryDeck) {
      try { localStorage.setItem(tokenKey,gallery.value()); } catch { /* Optional storage. */ }
    }
    $('print').disabled = !canDownloadPDF();
  }
});
gallery.start();

function canDownloadPDF() {
  const {total} = status(deck, cards);
  return !preparingPDF && gallery.ready() && (total >= 1 || !!gallery.value()) &&
    total <= 60 && Object.keys(deck).every(id => cards.has(id));
}

function renderDeck() {
  const grid = $('deck-view').value === 'grid';
  $('deck').classList.toggle('deck-grid', grid);
  const groups = new Map(['Pokémon', 'Entrenadores', 'Energías', 'Por identificar']
    .map(category => [category, []]));
  for (const [id, quantity] of Object.entries(deck)) {
    const card = cards.get(id);
    if (!card && !previews.has(id)) {
      previews.set(id, null);
      cardPreview(id).then(preview => {
        previews.set(id, preview);
        if (preview && deck[id] && !cards.has(id)) renderDeck();
      });
    }
    const preview = previews.get(id);
    const label = cardLabels[id];
    const name = card || preview ? localized(card ?? preview).name
      : ($('language').value === 'pt' ? label?.pt || label?.es : $('language').value === 'es' ? label?.es : label?.en) ?? label?.en ?? id;
    const category = card ? cardCategory(card) : label?.category ??
      ({pokemon: 'Pokémon', trainer: 'Entrenadores', entrenador: 'Entrenadores',
        energy: 'Energías', energia: 'Energías'})[normalize(preview?.category ?? '')] ??
      (magikarp.includes(id) ? 'Pokémon' : 'Por identificar');
    groups.get(groups.has(category) ? category : 'Por identificar').push({id, quantity, card, name, preview});
  }
  const sections = [];
  for (const [category, entries] of groups) {
    if (!entries.length) continue;
    entries.sort((a, b) => a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id));
    const count = entries.reduce((sum, entry) => sum + entry.quantity, 0);
    const section = el('section', null, {class: 'deck-category'});
    const content = el('div', null, {class: 'deck-category-cards'});
    section.append(el('h5', t(category) + ' · ' + count), content);
    sections.push(section);
    content.append(...entries.map(({id, quantity, card, name, preview}) => {
      const row = el('div', null, {class: 'deck-row'});
      const minus = button('−', () => change(id, -1));
      minus.setAttribute('aria-label', tr('Quitar {0}', name));
      const plus = button('+', () => change(id, 1), !canAdd(deck, cards, id));
      plus.setAttribute('aria-label', tr('Añadir {0}', name));
      row.append(el('b', quantity, {'aria-label': tr('{0} copias', quantity)}), minus, plus);
      if (!grid) {
        row.prepend(el('span', name));
        return row;
      }
      const tile = el('article', null, {class: 'tile deck-grid-card'});
      if (card) {
        const preview = button(null, () => openCardDetail(card));
        preview.className = 'tile-preview';
        preview.dataset.cardId = id;
        preview.setAttribute('aria-haspopup', 'dialog');
        const image = el('img', null, {alt: '', loading: 'lazy'});
        preview.append(image, el('strong', name));
        setCardImage(image, localized(card), 'low', () => {
          image.replaceWith(el('span', 'Imagen no disponible', {class: 'placeholder'}));
        });
        tile.append(preview);
      } else {
        tile.append(el('strong', name));
        if (preview) {
          const image = el('img', null, {alt: '', loading: 'lazy'});
          tile.prepend(image);
          setCardImage(image, localized(preview), 'low', () => image.remove());
        }
      }
      tile.append(row);
      return tile;
    }));
  }
  $('deck').replaceChildren(...(sections.length ? sections : [
    el('p', 'Tu baraja todavía está vacía.', {class: 'muted'})
  ]));
}

function render() {
  try {
    if (!temporaryDeck) localStorage.setItem(draftKey, JSON.stringify(deck));
  } catch { /* Optional storage. */ }
  const state = status(deck, cards);
  $('total').textContent = state.total + ' / 60';
  renderDeck();
  const addWater = $('add-basic-water');
  addWater.hidden = !basicWaterId;
  addWater.disabled = !canAdd(deck, cards, basicWaterId);
  $('print').disabled = !canDownloadPDF();
  renderCatalog();
  updateCardDetail();
}

$('add-basic-water').onclick = () => {
  if (canAdd(deck, cards, basicWaterId)) change(basicWaterId, 1);
};

$('clear').onclick = () => { if ((!Object.keys(deck).length && !gallery.value()) || confirm(t('¿Vaciar tu baraja?'))) { deck = {}; gallery.restore(''); render(); } };
for (const id of ['search', 'category', 'language']) $(id).addEventListener('input', () => { limit = 24; render(); });
$('language').value = language();
$('more').onclick = () => { limit += 24; renderCatalog(); };
$('deck-view').onchange = render;
async function loadProxyImage(card) {
  if (card.token) return gallery.pdf();
  const urls = new Set([...imageOptions(card, 'high'), ...imageOptions(card, 'low')]);
  for (const url of urls) {
    const fallback = Boolean(imageFallbackLanguage(card, url));
    const imageId = usesImage(card.reprint?.image, url) ? spanishReprints[card.id][0] : card.id;
    const backup = spanishImageBackups[imageId]?.image;
    const localSpanish = url === backup && /limitlesstcg\.nyc3\.cdn|tiendaslevelup\.cl/.test(url);
    const localEnglish = !usesImage(backup, url) &&
      (card.id === 'mcd16-4' || card.id === 'sm3.5-58') && url === card.image;
    const source = localSpanish || localEnglish
      ? './assets/pdf/' + imageId + (localSpanish ? '-es.jpg' : '-en.jpg')
      : url;
    try {
      const response = await fetch(source, {signal: AbortSignal.timeout(8000)});
      if (!response.ok) continue;
      const bitmap = await createImageBitmap(await response.blob());
      const canvas = document.createElement('canvas');
      canvas.width = 430;
      canvas.height = 600;
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return {data: canvas.toDataURL('image/jpeg', .92), fallback};
    } catch { /* Try the next source. */ }
  }
  throw new Error(card.name);
}

$('print').onclick = async () => {
  if (!canDownloadPDF()) return;
  const selected = Object.entries(deck).flatMap(([id, n]) => Array(n).fill({id, ...localized(cards.get(id))}));
  if (gallery.value()) selected.push({name:t('Token de Magikarp BREAK'), token:true});
  const note = $('print-status');
  preparingPDF = true;
  $('print').disabled = true;
  note.textContent = 'Preparando imágenes para el PDF…';
  try {
    const unique = [...new Set(selected)];
    const [{jsPDF}, results] = await Promise.all([
      import('https://cdn.jsdelivr.net/npm/jspdf@4.2.0/+esm'),
      Promise.allSettled(unique.map(loadProxyImage))
    ]);
    const missing = unique.filter((_, index) => results[index].status === 'rejected');
    if (missing.length) throw new Error(tr('Faltan imágenes para {0}.', [...new Set(missing.map(card => card.name))].join(', ')).replace(/\.$/, ''));
    if (results.some(result => result.value.fallback) &&
        !confirm(t('Algunas cartas no tienen imagen en el idioma seleccionado. ¿Descargar el PDF con las imágenes disponibles?'))) {
      note.textContent = 'Descarga cancelada.';
      return;
    }
    const images = new Map(unique.map((card, index) => [card, {index, ...results[index].value}]));
    const pdf = new jsPDF({unit: 'mm', format: 'a4', compress: true});
    pdf.setProperties({title: 'Epic Splash · Proxies'});
    selected.forEach((card, index) => {
      const position = index % 9;
      if (index && !position) pdf.addPage();
      const x = 10.5 + (position % 3) * 63;
      const y = 7 + Math.floor(position / 3) * 88;
      const image = images.get(card);
      pdf.addImage(image.data, 'JPEG', x, y, 63, 88, 'card-' + image.index);
      pdf.setDrawColor(68);
      pdf.setLineWidth(.15);
      pdf.setLineDashPattern([1, .8], 0);
      pdf.rect(x, y, 63, 88);
    });
    pdf.save('epic-splash-proxies.pdf');
    note.textContent = 'PDF descargado. Para conservar el tamaño de las cartas, imprime al 100 %.';
  } catch (error) {
    note.textContent = tr('No se pudo preparar el PDF: {0}.', error.message);
  } finally {
    preparingPDF = false;
    $('print').disabled = !canDownloadPDF();
  }
};

function applyCatalog(result) {
  cards = result.cards;
  basicWaterId = cards.get('xy1-134')?.key === 'water'
    ? 'xy1-134'
    : [...cards.values()].find(card => card.key === 'water')?.id;
  isPocket = result.isPocket;
  deck = cleanDeck(deck);
}

render();
catalog().then(result => {
  applyCatalog(result);
  ready = true;
  cardLabels = Object.fromEntries([...cards.values()].map(card => [
    card.id, {
      en: card.name, es: card.es?.name ?? spanishImageBackups[card.id]?.name, pt: card.pt?.name,
      category: cardCategory(card)
    }
  ]));
  try { localStorage.setItem(cardLabelsKey, JSON.stringify(cardLabels)); } catch { /* Optional storage. */ }
  const visibleCount = [...cards.values()].filter(card => card.key !== 'water').length;
  const notes = [tr('{0} impresiones disponibles', visibleCount)];
  if (result.missing.length) notes.push(tr('sin coincidencia en TCGdex: {0}', result.missing.join(', ')));
  $('catalog-status').textContent = notes.join(' · ');
  render();
  enrichPortugueseCards(cards).then(found => {
    if (!found) return;
    for (const card of cards.values()) {
      if (card.pt && cardLabels[card.id]) cardLabels[card.id].pt = card.pt.name;
    }
    try { localStorage.setItem(cardLabelsKey, JSON.stringify(cardLabels)); } catch { /* Optional storage. */ }
    render();
  });
}).catch(() => {
  $('catalog-status').replaceChildren('No se pudo cargar el catálogo. ', button('Reintentar', () => location.reload()));
});

connect({
  gallery,
  snapshot: () => ({...deck}),
  load: (candidate, temporary = false, token = '') => {
    temporaryDeck = temporary;
    deck = cleanDeck(candidate);
    gallery.restore(token);
    render();
  }
});
