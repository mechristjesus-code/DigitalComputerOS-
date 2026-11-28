export function emptyEditor() {
  return { originalPath: null, path: '', originalContent: '', content: '', modifiedAt: null, type: 'text', draft: false };
}
export function openEditor(file) {
  return { originalPath: file.path, path: file.path, originalContent: file.content, content: file.content, modifiedAt: file.modifiedAt ?? null, type: file.type || 'text', draft: false };
}
export function newEditor(path) {
  return { ...emptyEditor(), path, draft: true };
}
export function isDirty(editor) {
  if (editor.draft) return true;
  if (!editor.path && !editor.originalPath) return false;
  return editor.originalPath === null || editor.path !== editor.originalPath || editor.content !== editor.originalContent;
}
export function discardEditor(editor) {
  return editor.originalPath === null ? emptyEditor() : { ...editor, path: editor.originalPath, content: editor.originalContent };
}
export function saveRequest(editor) {
  if (editor.originalPath && editor.path !== editor.originalPath) {
    throw new Error('Save or discard content changes before renaming.');
  }
  return { url: '/api/files', method: 'PUT', payload: { path: editor.path, content: editor.content } };
}
export function renameRequest(editor, to) {
  if (!editor.originalPath || isDirty(editor)) throw new Error('Save or discard content changes before renaming.');
  return { url: '/api/files/rename', method: 'POST', payload: { from: editor.originalPath, to } };
}
export function matchesFile(file, query) {
  return file.path.toLowerCase().includes(query.trim().toLowerCase());
}
