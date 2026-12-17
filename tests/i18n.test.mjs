import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {translations, t, tr, supportedLanguages} from '../public/i18n.mjs';

test('supports three independent UI languages', () => {
  assert.deepEqual(supportedLanguages, ['es', 'en', 'pt']);
  for (const language of ['en', 'pt']) {
    for (const [source, row] of Object.entries(translations)) {
      assert.ok(row[language], 'Missing ' + language + ' translation for ' + source);
    }
  }
});
test('uses contextual official TCG terminology', () => {
  assert.equal(translations['Partidario'].en, 'Supporter');
  assert.equal(translations['Partidario'].pt, 'Apoiador');
  assert.equal(translations['Estadio'].pt, 'Estádio');
  assert.equal(translations['Herramienta'].pt, 'Ferramenta Pokémon');
  assert.match(translations['Si dejas Fuera de Combate a un Pokémon del rival con Epic Splash mientras tu Pokémon Activo está Confundido, tomas una carta de Premio adicional.'].en, /Epic Splash/);
});
test('interpolates localized content without changing card names or IDs', () => {
  const message = tr('{0} · Máx. {1}', 'Amoonguss', 2);
  assert.match(message, /Amoonguss/);
  assert.match(message, /2/);
  assert.equal(t('Epic Splash'), 'Epic Splash');
});
test('language selector and original filter values remain stable', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /data-site-language="es"/);
  assert.match(html, /data-site-language="en"/);
  assert.match(html, /data-site-language="pt"/);
  assert.match(html, /<option value="Entrenadores">Entrenadores<\/option>/);
});
