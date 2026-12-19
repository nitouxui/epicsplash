import {$,el,button} from './ui.mjs';
import {language,t,tr} from './i18n.mjs?v=2';
import {stock, originalId, tokenForPDF} from './break-art.mjs';
import {galleryManager} from './gallery-admin.mjs?v=2';

const art = 'art', winner = 'winner';
const heading = kind => kind === art ? 'Magikarp BREAK' : 'Hall of Fame';
const raw = (tag,text) => el(tag,text,{'data-no-translate':''});

function caption(item) {
  const copy = el('div',null,{class:'gallery-caption','data-no-translate':''});
  copy.append(raw('strong',item.title));
  const by = el('span',null);
  if (/^https:\/\//i.test(item.url)) {
    by.append(el('a',item.credit + ' ↗',{href:item.url,target:'_blank',rel:'noopener noreferrer'}));
  } else by.append(item.credit);
  copy.append(by);
  if (item.kind === winner) {
    const date = new Intl.DateTimeFormat(({es:'es-CL',en:'en-US',pt:'pt-BR'})[language()],
      {dateStyle:'medium',timeZone:'UTC'}).format(new Date(item.date + 'T00:00:00Z'));
    copy.append(el('time',date,{datetime:item.date}));
  }
  return copy;
}

export function galleries({key, change}) {
  const dialog = $('gallery-dialog');
  const content = $('gallery-content');
  const include = $('include-break-token');
  const rows = {art:[],winner:[]};
  const states = {art:'loading',winner:'loading'};
  const watching = new Set();
  const list = kind => kind === art ? [...rows.art,...stock] : rows.winner;
  let store, manager, selection = '', objectURL, viewing, picker = false;
  const current = () => list(art).find(row => row.id === selection);
  const fallback = () => selection && !current() && states.art !== 'loading';
  const selected = () => current() ?? (fallback() ? stock[0] : undefined);

  async function imageBlob(item) {
    if (!item.image) return store.full(item.id);
    const response = await fetch(item.image,{signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw new Error(t('Imagen no disponible'));
    return response.blob();
  }

  function renderToken() {
    include.checked = !!selection;
    const item = selected();
    $('token-row').hidden = !selection;
    $('token-note').textContent = fallback()
      ? 'El diseño elegido no está disponible. Se imprimirá el original de Unown.'
      : selection && !item ? 'Cargando diseño…' : '';
    const image = $('token-preview');
    if (item) {
      image.src = item.thumb;
      image.alt = item.alt || item.title;
    } else image.removeAttribute('src');
    image.hidden = !item;
    $('token-title').textContent = item?.title ?? '';
    $('token-credit').textContent = item?.credit ?? '';
    change();
  }

  function restore(id) {
    selection = typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : '';
    if (selection) watch(art);
    renderToken();
  }

  function use(item) {
    const fromGallery = !$('magikarp-break').hidden;
    if (dialog.open) dialog.close();
    restore(item.id);
    if (fromGallery) location.hash = 'constructor';
    const focus = () => {
      $('token-choose').focus({preventScroll:true});
      $('token-box').scrollIntoView({block:'center'});
    };
    if (fromGallery) window.addEventListener('hashchange',focus,{once:true});
    else focus();
  }

  function useButton(item) {
    const action = button('Usar como token',() => use(item));
    action.className = 'token-action';
    action.setAttribute('aria-label',tr('Usar «{0}» de {1} como token',item.title,item.credit));
    return action;
  }

  function tile(item, choose = false) {
    const article = el('article',null,{class:'gallery-item ' + item.kind});
    const open = button(null,() => choose ? use(item) : show(item));
    open.className = 'gallery-thumb';
    open.setAttribute('aria-label',choose ? tr('Elegir «{0}» de {1}',item.title,item.credit) : tr('Ampliar «{0}» de {1}',item.title,item.credit));
    if (choose) open.setAttribute('aria-pressed',String(item.id === selection));
    else open.setAttribute('aria-haspopup','dialog');
    const img = el('img',null,{src:item.thumb,loading:'lazy',alt:item.alt || item.title,decoding:'async'});
    img.onerror = () => img.replaceWith(el('span','Imagen no disponible'));
    open.append(img);
    article.append(open,caption(item));
    if (!choose && item.kind === art) article.append(useButton(item));
    return article;
  }

  function render(kind) {
    const entries = list(kind);
    $(kind+'-grid').replaceChildren(...entries.map(item => tile(item)));
    if (kind === winner) {
      $('winner-empty').hidden = entries.length > 0 || states.winner !== 'ready';
      $('winner-status').textContent = states.winner === 'loading' ? 'Cargando galería…'
        : states.winner === 'error' ? 'No se pudo cargar la galería.' : '';
    }
    if (kind === art && picker) showPicker();
    if (viewing?.kind === kind && !entries.some(item => item.id === viewing.id)) dialog.close();
    manager?.update();
  }

  function release() {
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = undefined;
  }
  function showPicker() {
    picker = true;
    viewing = undefined;
    release();
    dialog.classList.add('token-picker');
    $('gallery-heading').textContent = 'Elige tu token de Magikarp BREAK';
    const grid = el('div',null,{class:'gallery-grid'});
    grid.append(...list(art).map(item => tile(item,true)));
    content.replaceChildren(grid);
    if (!dialog.open) dialog.showModal();
  }

  function step(delta) {
    if (!viewing) return;
    const entries = list(viewing.kind);
    const index = entries.findIndex(item => item.id === viewing.id);
    show(entries[(index + delta + entries.length) % entries.length]);
  }

  async function show(item) {
    picker = false;
    viewing = item;
    release();
    dialog.classList.remove('token-picker');
    const entries = list(item.kind);
    const n = entries.findIndex(row => row.id === item.id) + 1;
    $('gallery-heading').textContent = heading(item.kind) + ' · ' + n + ' / ' + entries.length;
    const image = el('img',null,{src:item.image ?? item.thumb,alt:item.alt || item.title});
    const frame = el('div',image,{class:'gallery-full'});
    image.onerror = () => frame.replaceChildren(el('span','Imagen no disponible'));
    const footer = el('div',null,{class:'gallery-footer'});
    const meta = caption(item);
    meta.setAttribute('aria-live','polite');
    footer.append(meta);
    if (item.kind === art && $('administracion').hidden) footer.append(useButton(item));
    const bar = el('div',null,{class:'gallery-steps'});
    for (const [direction,label] of [[-1,'Anterior'],[1,'Siguiente']]) {
      const control = button(direction === 1 ? '→' : '←',() => step(direction));
      control.setAttribute('aria-label',label);
      control.dataset.step = direction;
      if (entries.length > 1) bar.append(control);
    }
    footer.append(bar);
    const focus = document.activeElement?.dataset.step;
    content.replaceChildren(frame,footer);
    if (!dialog.open) dialog.showModal();
    if (focus) bar.querySelector('[data-step="' + focus + '"]')?.focus();
    if (item.image) return;
    try {
      const full = await imageBlob(item);
      if (image.isConnected && dialog.open) image.src = objectURL = URL.createObjectURL(full);
    } catch {
      frame.append(el('small','Vista previa. No se pudo cargar la imagen completa.'));
    }
  }

  function watch(kind) {
    if (!store || watching.has(kind)) return;
    watching.add(kind);
    store.listen(kind, result => {
      rows[kind] = result;
      states[kind] = 'ready';
      render(kind);
      if (kind === art) renderToken();
    }, () => unavailable(kind));
  }
  function unavailable(kind) {
    states[kind] = 'error';
    render(kind);
    if (kind === art) renderToken();
  }
  function visit() {
    if (!$('magikarp-break').hidden || selection) watch(art);
    if (!$('hall-of-fame').hidden) watch(winner);
  }
  $('gallery-close').onclick = () => dialog.close();
  dialog.addEventListener('close',() => {
    release();
    picker = false;
    viewing = undefined;
    content.replaceChildren();
  });
  dialog.addEventListener('keydown',event => {
    if (!viewing || !['ArrowRight','ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  });
  $('token-choose').onclick = () => { watch(art); showPicker(); };
  include.onchange = () => restore(include.checked ? originalId : '');
  window.addEventListener('hashchange',() => {
    if (dialog.open) dialog.close();
    visit();
  });
  document.addEventListener('epic:language-change',() => {
    render(art);
    render(winner);
    renderToken();
  });
  render(art);
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* Optional storage. */ }
  // Initial restore is performed by the builder after its callbacks are bound.
  return {
    start:() => restore(saved),
    attach(source) { store = source; visit(); },
    offline() { unavailable(art); unavailable(winner); },
    resetAdmin() { manager = undefined; },
    admin(uid, editable) {
      manager = galleryManager({store,rows,states,uid,editable,show,watch});
      return manager.panel;
    },
    restore,
    value:() => selection,
    ready:() => !selection || !!selected(),
    pdf:() => tokenForPDF(selected(),imageBlob)
  };
}
