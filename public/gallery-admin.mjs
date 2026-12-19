import {el,button} from './ui.mjs';
import {t,tr} from './i18n.mjs?v=2';
import {prepareUpload, allowedTypes} from './gallery-store.mjs?v=2';

const messages = {
  offline:'No se pudo conectar con la galería. Comprueba los permisos de Firestore y vuelve a cargar la página.',
  error:'No se pudieron guardar los cambios. Revisa tu conexión y tus permisos.'
};
export function galleryManager({store, rows, states, uid, editable, show, watch}) {
  const panel = el('section',null,{class:'manager gallery-manager'});
  const label = el('label','Galería');
  const select = el('select',null);
  select.append(el('option','Hall of Fame',{value:'winner'}),el('option','Magikarp BREAK',{value:'art'}));
  label.append(select);
  const add = button('Agregar imagen',() => edit());
  add.className = 'primary';
  const actions = el('div',null,{class:'actions'});
  actions.append(label,add);
  const feedback = el('p',null,{role:'status'});
  const list = el('div',null);
  const form = el('form',null,{class:'gallery-editor',hidden:''});
  const title = el('h3',null,{tabindex:'-1'});
  panel.append(actions,feedback,form,list);
  let kind = 'winner';
  function finish() {
    form.hidden = true;
    form.replaceChildren();
    list.hidden = actions.hidden = false;
    feedback.textContent = '';
    add.focus();
  }
  async function remove(row) {
    if (!confirm(tr('¿Eliminar «{0}»?',row.title))) return;
    panel.inert = true;
    try {
      await store.remove(row);
      feedback.textContent = tr('Se eliminó «{0}».',row.title);
    } catch { feedback.textContent = messages.error; }
    finally { panel.inert = false; }
  }
  function update() {
    const status = states[kind];
    add.disabled = status !== 'ready';
    if (!rows[kind].length || status !== 'ready') {
      const text = status === 'loading' ? 'Cargando galería…' : status === 'error' ? messages.offline
        : kind === 'art' ? 'Aquí aparecerán los diseños que subas. Las obras del documento original ya están en la galería.' : 'Aún no hay ganadores publicados.';
      list.replaceChildren(el('p',text,{class:'muted'}));
      return;
    }
    list.replaceChildren(...rows[kind].map(row => {
      const line = el('div',null,{class:'deck-row gallery-entry'});
      const preview = button(null,() => show(row));
      preview.setAttribute('aria-label',tr('Ampliar «{0}» de {1}',row.title,row.credit));
      preview.append(el('img',null,{src:row.thumb,alt:'',loading:'lazy'}));
      line.append(preview,el('span',row.title + ' · ' + row.credit + (row.date ? ' · ' + row.date : ''),{'data-no-translate':''}));
      if (editable(row)) line.append(button('Editar',() => edit(row)),button('Eliminar',() => remove(row)));
      return line;
    }));
  }
  function edit(row) {
    const art = kind === 'art';
    let upload, pending;
    actions.hidden = list.hidden = true;
    feedback.textContent = '';
    form.hidden = false;
    title.textContent = row ? tr('Editando «{0}»',row.title) : art ? 'Nuevo diseño' : 'Nuevo ganador';
    form.replaceChildren(title);
    const fields = el('div',null,{class:'gallery-fields'});
    const field = (name,text,maxlength,required=true,type='text') => {
      const wrapper = el('label',text);
      const input = el('input',null,{type,name,maxlength});
      input.required = required;
      input.value = row?.[name] ?? '';
      wrapper.append(input);
      fields.append(wrapper);
      return input;
    };
    const name = field('title',art ? 'Título del diseño' : 'Nombre o alias',100);
    const by = field('credit',art ? 'Artista' : 'Torneo',140);
    const link = art ? field('url','Perfil del artista (opcional)',500,false,'url') : null;
    const date = art ? null : field('date','Fecha del torneo',10,true,'date');
    const alt = field('alt','Descripción de la imagen (opcional)',240,false);
    const fileLabel = el('label',row ? 'Reemplazar imagen (opcional)' : 'Imagen');
    const file = el('input',null,{type:'file',name:'image',accept:allowedTypes.join(',')});
    file.required = !row;
    fileLabel.append(file,el('small','JPG, PNG o WebP · Máx. 12 MB'));
    if (art) fileLabel.append(el('small','Sube el token completo. Para imprimir se recomienda el formato horizontal de 88 × 63 mm.'));
    const preview = el('img',null,{alt:'Vista previa',class:'upload-preview'});
    if (row) preview.src = row.thumb;
    else preview.hidden = true;
    const submit = el('button',row ? 'Guardar cambios' : 'Publicar',{type:'submit',class:'primary'});
    const cancel = button('Cancelar edición',finish);
    const controls = el('div',null,{class:'actions'});
    controls.append(submit,cancel);
    form.append(fields,fileLabel,preview,controls);
    title.focus();
    file.onchange = async () => {
      const selected = file.files[0];
      pending = selected;
      upload = undefined;
      preview.hidden = !row;
      if (row) preview.src = row.thumb;
      feedback.textContent = '';
      submit.disabled = !!selected;
      if (!selected) return;
      feedback.textContent = 'Preparando imagen…';
      try {
        const image = await prepareUpload(selected);
        if (pending !== selected || !file.isConnected) return;
        upload = image;
        preview.src = 'data:image/jpeg;base64,' + btoa(Array.from(image.thumb,n=>String.fromCharCode(n)).join(''));
        preview.hidden = false;
        feedback.textContent = '';
        submit.disabled = false;
      } catch (error) {
        if (pending !== selected || !file.isConnected) return;
        feedback.textContent = error.message;
        file.value = '';
        submit.disabled = !row;
      }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || (!upload && !row)) return;
      if (!name.value.trim() || !by.value.trim()) {
        feedback.textContent = 'Completa los campos obligatorios.';
        return;
      }
      if (link?.value && !/^https:\/\//i.test(link.value)) {
        feedback.textContent = 'Usa un enlace https.';
        return;
      }
      panel.inert = true;
      const payload = {kind,title:name.value.trim(),credit:by.value.trim(),owner:row?.owner ?? uid,
        date:date?.value ?? '',url:link?.value.trim() ?? '',alt:alt.value.trim()};
      feedback.textContent = 'Guardando…';
      try {
        await store.save(row,payload,upload);
        panel.inert = false;
        finish();
        feedback.textContent = row ? tr('Cambios guardados en «{0}».',payload.title) : tr('«{0}» se publicó.',payload.title);
      } catch { feedback.textContent = messages.error; }
      finally { panel.inert = false; }
    };
  }
  select.onchange = () => {
    kind = select.value;
    feedback.textContent = '';
    panel.activate();
  };
  panel.activate = () => { watch(kind); update(); };
  return {panel,update};
}
