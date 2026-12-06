export const WORKSPACE_KEY = 'pseudocode-studio.v2';
export const LEGACY_KEY = 'pseudocode-studio.v1';

export function createFileId() { return globalThis.crypto.randomUUID(); }

export function loadWorkspace(storage, initialDocument, makeId = createFileId) {
  const saved = storage.getItem(WORKSPACE_KEY);
  if (saved) {
    const workspace = JSON.parse(saved);
    if (!Array.isArray(workspace.files) || !workspace.files.length ||
        workspace.files.some(file => !file || typeof file.id !== 'string' || typeof file.title !== 'string' || typeof file.doc !== 'string') ||
        new Set(workspace.files.map(file => file.id)).size !== workspace.files.length) {
      throw new Error('Saved workspace could not be read');
    }
    return {version:2,files:workspace.files,activeId:workspace.files.some(f=>f.id===workspace.activeId) ? workspace.activeId : workspace.files[0].id};
  }
  const legacy = storage.getItem(LEGACY_KEY);
  const data = legacy ? JSON.parse(legacy) : null;
  if (legacy && (!data || typeof data.doc !== 'string')) throw new Error('Saved document could not be read');
  const file = {id:makeId(),title:typeof data?.title === 'string' ? data.title : 'Untitled algorithm',doc:data?.doc ?? initialDocument};
  return {version:2,files:[file],activeId:file.id};
}

export function currentFile(workspace) { return workspace.files.find(file=>file.id===workspace.activeId); }
export function updateFile(workspace, title, doc) { Object.assign(currentFile(workspace), {title,doc}); }
export function addFile(workspace, makeId = createFileId) {
  const titles = new Set(workspace.files.map(file=>file.title.trim().toLowerCase()));
  let title = 'Untitled algorithm', number = 2;
  while (titles.has(title.toLowerCase())) title = `Untitled algorithm ${number++}`;
  const file = {id:makeId(),title,doc:''};
  workspace.files.push(file); workspace.activeId = file.id;
  return file;
}

export function importFile(workspace, name, text, makeId = createFileId) {
  if (!/\.pseudo$/i.test(name)) throw new Error('Choose a .pseudo file');
  if (text.includes('\0')) throw new Error('File is not plain text');
  const base = name.replace(/\.pseudo$/i, '').trim() || 'Untitled algorithm';
  const titles = new Set(workspace.files.map(file=>file.title.trim().toLowerCase()));
  let title = base, suffix = 2;
  while (titles.has(title.toLowerCase())) title = `${base} (${suffix++})`;
  const file = {id:makeId(),title,doc:text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')};
  workspace.files.push(file);workspace.activeId=file.id;
  return file;
}
export function removeFile(workspace, id, makeId = createFileId) {
  const index = workspace.files.findIndex(file=>file.id===id);
  if(index < 0) return false;
  workspace.files.splice(index,1);
  if(!workspace.files.length) addFile(workspace,makeId);
  else if(workspace.activeId===id) workspace.activeId=workspace.files[Math.min(index,workspace.files.length-1)].id;
  return true;
}
