// Only publish a tested revision over the exact preceding policy. If an
// administrator edited the live policy, reconcile it in Git before retrying.
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {cert, initializeApp} from 'firebase-admin/app';
import {getSecurityRules} from 'firebase-admin/security-rules';

const normalize = s => s.replaceAll('\r\n','\n').trim();
const expected = normalize(execFileSync('git',['show','HEAD^:firestore.rules'],{encoding:'utf8'}));
const next = await readFile('firestore.rules','utf8');
const projectId = process.env.FIREBASE_PROJECT_ID;
const account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
if (!projectId || account.project_id !== projectId) throw new Error('Firebase project mismatch.');
const rules = getSecurityRules(initializeApp({projectId,credential:cert(account)}));
async function active() {
  const policy = await rules.getFirestoreRuleset();
  if (policy.source.length !== 1) throw new Error('Review live rules before deployment.');
  return normalize(policy.source[0].content);
}
const before = await active();
if (before === normalize(next)) {
  console.log('Firestore already has this policy.');
} else {
  if (before !== expected) throw new Error('Live rules differ from the parent revision. Nothing was overwritten.');
  await rules.releaseFirestoreRulesetFromSource(next);
  if (await active() !== normalize(next)) throw new Error('Could not verify the active rules.');
  console.log('Verified the deployed Firestore rules.');
}
