import {t} from './i18n.mjs?v=2';

export const allowedTypes = ['image/jpeg','image/png','image/webp'];
export const maxUpload = 12 * 1024 * 1024;

// Re-encode both versions locally. Metadata and the thumbnail travel together.
// The larger file is only read on demand, for full view or printing.
async function encode(bitmap, limit, maxBytes) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, limit/Math.max(bitmap.width,bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width*scale));
  canvas.height = Math.max(1, Math.round(bitmap.height*scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [.93,.84,.72,.59,.45]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= maxBytes) return new Uint8Array(await blob.arrayBuffer());
  }
  throw new Error(t('La imagen es demasiado grande. Prueba con otra de menor resolución.'));
}

export async function prepareUpload(file) {
  if (!allowedTypes.includes(file.type) || !file.size || file.size > maxUpload)
    throw new Error(t('Elige un archivo JPG, PNG o WebP de hasta 12 MB.'));
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error(t('No se pudo leer la imagen.')); }
  try {
    return {thumb:await encode(bitmap, 440, 68000), full:await encode(bitmap, 1800, 900000)};
  } finally { bitmap.close(); }
}

export function galleryStore(db, store) {
  const collection = db.collection(store,'gallery');
  const file = ref => db.doc(ref,'images','full');
  const bytes = arr => db.Bytes.fromUint8Array(arr);
  return {
    listen(kind, receive, error) {
      return db.onSnapshot(db.query(collection,db.where('kind','==',kind)), result => {
        const rows = result.docs.map(doc => {
          const data = doc.data();
          return {id:doc.id, kind, title:data.title, credit:data.credit, url:data.url, date:data.date,
            alt:data.alt, owner:data.owner, createdAt:data.createdAt, thumb:'data:image/jpeg;base64,' + data.thumb.toBase64()};
        });
        rows.sort((a,b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
        receive(rows);
      },error);
    },
    async full(id) {
      const doc = await db.getDoc(file(db.doc(collection,id)));
      if (!doc.exists()) throw new Error(t('Imagen no disponible'));
      return new Blob([doc.data().image.toUint8Array()], {type:'image/jpeg'});
    },
    async save(record, fields, image) {
      const ref = record ? db.doc(collection,record.id) : db.doc(collection);
      const batch = db.writeBatch(store);
      const data = {...fields, createdAt:record?.createdAt ?? Date.now()};
      if (image) {
        data.thumb = bytes(image.thumb);
        batch.set(file(ref), {image:bytes(image.full)});
      }
      if (record) batch.update(ref,data);
      else batch.set(ref,data);
      await batch.commit();
    },
    async remove(record) {
      const ref = db.doc(collection,record.id);
      const batch = db.writeBatch(store);
      batch.delete(file(ref));
      batch.delete(ref);
      await batch.commit();
    }
  };
}
