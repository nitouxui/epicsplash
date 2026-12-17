import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {enrichPortugueseCards} from '../public/catalog.mjs';

test('Portuguese catalog adds only exact printing IDs without changing game limits', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /\/v2\/pt\/cards$/);
    return {ok:true,json:async()=>[
      {id:'neo1-101',name:'Leite Moo-Moo',image:'https://assets.tcgdex.net/pt/neo/neo1/101'},
      {id:'different-101',name:'Other printing',image:'https://assets.tcgdex.net/pt/other/101'}
    ]};
  };
  try {
    const cards = new Map([['neo1-101',{id:'neo1-101',name:'Moo-Moo Milk',key:'Moo-Moo Milk *',max:1,group:'Objeto'}]]);
    assert.equal(await enrichPortugueseCards(cards),1);
    assert.equal(cards.size,1);
    const card=cards.get('neo1-101');
    assert.equal(card.pt.name,'Leite Moo-Moo');
    assert.equal(card.max,1);
    assert.equal(card.key,'Moo-Moo Milk *');
    assert.equal(card.group,'Objeto');
  } finally { globalThis.fetch=originalFetch; }
});

test('Portuguese catalog failure does not prevent Spanish or English usage', async () => {
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>{throw new Error('Network offline');};
  try {
    const cards=new Map([['neo4-104',{id:'neo4-104',name:'Heal Powder',max:1}]]);
    assert.equal(await enrichPortugueseCards(cards),0);
    assert.equal(cards.get('neo4-104').name,'Heal Powder');
  } finally {globalThis.fetch=originalFetch;}
});

test('card selector adds Portuguese without changing category keys', async () => {
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  assert.match(html, /<option value="pt">Português \(Brasil\)<\/option>/);
  assert.match(html, /<option value="Entrenadores">Entrenadores<\/option>/);
});
