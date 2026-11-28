import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyEditor, openEditor, newEditor, isDirty, discardEditor, saveRequest, renameRequest, matchesFile } from '../public/workspace-editor.js';

test('opened files begin clean and content changes become dirty', () => {
  const editor = openEditor({ path: '/projects/a.md', content: 'original', type: 'markdown', modifiedAt: null });
  assert.equal(isDirty(emptyEditor()), false);
  assert.equal(isDirty(editor), false);
  assert.equal(isDirty({ ...editor, content: 'changed' }), true);
  assert.equal(discardEditor({ ...editor, content: 'changed' }).content, 'original');
});
test('new drafts are unsaved, have explicit paths, and can be discarded', () => {
  const editor = newEditor('/projects/new.md');
  assert.equal(isDirty(editor), true);
  assert.deepEqual(discardEditor(editor), emptyEditor());
  assert.equal(isDirty({ ...editor, path: '', content: 'unsaved' }), true);
  assert.deepEqual(saveRequest(editor).payload, { path: '/projects/new.md', content: '' });
});
test('rename uses a dedicated atomic endpoint and refuses unsaved content', () => {
  const editor = openEditor({ path: '/projects/a.md', content: 'original' });
  assert.deepEqual(renameRequest(editor, '/projects/b.md'), {
    url: '/api/files/rename', method: 'POST', payload: { from: '/projects/a.md', to: '/projects/b.md' },
  });
  assert.throws(() => renameRequest({ ...editor, content: 'unsaved' }, '/projects/b.md'), /Save or discard/);
  assert.throws(() => saveRequest({ ...editor, path: '/projects/b.md' }), /before renaming/);
  assert.throws(() => renameRequest(newEditor('/projects/new.md'), '/projects/b.md'), /Save or discard/);
});
test('discarding edits restores path and content together', () => {
  const editor = openEditor({ path: '/projects/a.md', content: 'original' });
  const restored = discardEditor({ ...editor, path: '/projects/b.md', content: 'changed' });
  assert.equal(restored.path, '/projects/a.md');
  assert.equal(restored.content, 'original');
  assert.equal(isDirty(restored), false);
});
test('virtual file filtering is case-insensitive and handles empty matches', () => {
  assert.equal(matchesFile({ path: '/projects/Welcome.md' }, ' WELCOME '), true);
  assert.equal(matchesFile({ path: '/readme.txt' }, 'missing'), false);
  assert.equal(matchesFile({ path: '/readme.txt' }, ''), true);
});
