import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {stock,originalId,tokenLayout} from '../public/break-art.mjs';
import {prepareUpload,maxUpload} from '../public/gallery-store.mjs';
import {translations} from '../public/i18n.mjs';

test('the nine credited designs have local print files and distinct lightweight previews',async()=>{
  assert.equal(stock.length,9);
  assert.equal(new Set(stock.map(x=>x.id)).size,stock.length);
  assert.equal(stock.find(x=>x.id===originalId).credit,'Unown');
  for (const row of stock) {
    assert.ok(row.credit && row.title && row.kind==='art');
    assert.match(row.id,/^[A-Za-z0-9_-]{1,80}$/);
    assert.doesNotMatch(row.image,/template/);
    const info = file=>stat(new URL('../public/'+file,import.meta.url));
    const [image,thumb]=await Promise.all([info(row.image),info(row.thumb)]);
    assert.ok(image.size>thumb.size && thumb.size>0);
    if (row.corners) assert.equal(row.corners.length,8);
  }
});

test('rotates horizontal tokens into a 63 × 88 mm slot without cropping or stretching',()=>{
  for (const [w,h] of [[562,403],[63,88],[88,63],[100,100],[150,30]]) {
    const box=tokenLayout(w,h,756,1056);
    assert.equal(box.rotate,w>h);
    assert.ok(Math.abs(box.width/box.height-w/h)<1e-6);
    assert.ok(box.x>=-1e-6 && box.y>=-1e-6);
    assert.ok(Math.abs(box.width+2*box.x-(box.rotate?1056:756))<1e-6);
    assert.ok(Math.abs(box.height+2*box.y-(box.rotate?756:1056))<1e-6);
  }
});

test('invalid upload formats, empty files and large images fail before decoding',async()=>{
  for (const file of [{type:'image/svg+xml',size:128},{type:'image/jpeg',size:0},{type:'image/png',size:maxUpload+1}])
    await assert.rejects(prepareUpload(file),/12 MB/);
});

test('gallery anchors, selection and admin labels are available in all site languages',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  for(const id of ['hall-of-fame','magikarp-break']){
    assert.ok(html.includes('href="#'+id+'"') && html.includes('id="'+id+'"'));
  }
  for(const label of ['Cambiar diseño','Usar como token','Galerías','Agregar imagen','Nombre o alias','Título del diseño']) {
    assert.ok(translations[label].en && translations[label].pt);
  }
});

test('all UI modules share one cache-busted language instance',async()=>{
  const imports = new Set();
  for (const name of ['app','cloud','galleries','gallery-admin','gallery-store']) {
    const src = await readFile(new URL('../public/'+name+'.mjs',import.meta.url),'utf8');
    const path = src.match(/from '(\.\/i18n\.mjs[^']*)'/)?.[1];
    assert.match(path,/\?v=[0-9]+$/);
    imports.add(path);
  }
  assert.equal(imports.size,1);
});
