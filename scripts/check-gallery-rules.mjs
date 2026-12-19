// Run under the Firestore emulator. Never connect to the live project.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment, assertFails} from '@firebase/rules-unit-testing';
import * as db from 'firebase/firestore';
import {galleryStore} from '../public/gallery-store.mjs';

assert.ok(process.env.FIRESTORE_EMULATOR_HOST);
const env = await initializeTestEnvironment({projectId:'demo-epic-splash',
  firestore:{rules:await readFile('firestore.rules','utf8')}});
try {
  await env.withSecurityRulesDisabled(async ctx => {
    const store = ctx.firestore();
    for (const name of ['creator','other','superadmin']) {
      await db.setDoc(db.doc(store,'roles',name),{role:name === 'superadmin' ? name : 'editor'});
    }
  });
  const editor = env.authenticatedContext('creator').firestore();
  const other = env.authenticatedContext('other').firestore();
  const admin = env.authenticatedContext('superadmin').firestore();
  const visitor = env.unauthenticatedContext().firestore();
  const signed = env.authenticatedContext('norole').firestore();
  const data = {kind:'art',title:'Splash',credit:'Artist',url:'',date:'',owner:'creator',alt:''};
  const image = {thumb:new Uint8Array([1,2,3]),full:new Uint8Array([4,5,6])};
  const gallery = client => galleryStore(db,client);
  await assertFails(gallery(visitor).save(null,data,image));
  await assertFails(gallery(signed).save(null,{...data,owner:'norole'},image));
  await assertFails(gallery(other).save(null,data,image));
  await assertFails(gallery(editor).save(null,{...data,url:'javascript:alert(1)'},image));
  await assertFails(gallery(editor).save(null,{...data,kind:'winner'},image));
  await assertFails(gallery(editor).save(null,data,{...image,full:new Uint8Array(900001)}));
  await gallery(editor).save(null,data,image);
  await gallery(editor).save(null,{...data,kind:'winner',date:'2026-12-01'},image);
  const listing = await db.getDocs(db.query(db.collection(visitor,'gallery'),db.where('kind','==','art')));
  assert.equal(listing.size,1);
  const row = {id:listing.docs[0].id,...listing.docs[0].data()};
  assert.equal((await gallery(visitor).full(row.id)).size,3);
  const parent = db.doc(editor,'gallery',row.id);
  await assertFails(db.deleteDoc(parent));
  await assertFails(db.deleteDoc(db.doc(parent,'images','full')));
  await assertFails(db.updateDoc(parent,{kind:'winner',date:'2026-12-01'}));
  await assertFails(db.updateDoc(parent,{owner:'other'}));
  await assertFails(gallery(other).save(row,data,image));
  await assertFails(gallery(other).remove(row));
  await gallery(editor).save(row,{...data,title:'Updated'});
  await gallery(admin).save(row,data,{...image,full:new Uint8Array([7,8])});
  assert.equal((await gallery(visitor).full(row.id)).size,2);
  const deck = db.doc(editor,'decks','mock');
  await db.setDoc(deck,{owner:'creator',title:'Sample',cards:{'xy1-134':1}});
  await db.updateDoc(deck,{breakToken:row.id});
  await db.updateDoc(deck,{breakToken:'magikarp-break-token'});
  await assertFails(db.updateDoc(deck,{breakToken:'https://example.com'}));
  await db.updateDoc(deck,{breakToken:db.deleteField()});
  await gallery(admin).remove(row);
  assert.equal((await db.getDoc(parent)).exists(),false);
  console.log('Gallery access, ownership, full image lifecycle and deck selection passed.');
} finally {
  await env.cleanup();
}
