import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORKSPACE_KEY,LEGACY_KEY,loadWorkspace,currentFile,updateFile,addFile,removeFile,importFile} from '../src/workspace.js';
let counter=0;
const id=()=>`file-${++counter}`;
function storage(entries={}) { const values=new Map(Object.entries(entries));return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}; }
test('migrates existing single document without losing blank content or its backup',()=>{
  const original=JSON.stringify({title:'My existing algorithm',doc:''});
  const store=storage({[LEGACY_KEY]:original});const workspace=loadWorkspace(store,'example',id);
  assert.equal(currentFile(workspace).doc,'');assert.equal(currentFile(workspace).title,'My existing algorithm');
  store.setItem(WORKSPACE_KEY,JSON.stringify(workspace));assert.equal(store.getItem(LEGACY_KEY),original);
});
test('files keep independent contents and the selected file survives reload',()=>{
  const store=storage(), workspace=loadWorkspace(store,'original',id), first=workspace.activeId;
  updateFile(workspace,'First file','print 1');addFile(workspace,id);const second=workspace.activeId;
  updateFile(workspace,'Second file','print 2');workspace.activeId=first;
  assert.equal(currentFile(workspace).doc,'print 1');
  store.setItem(WORKSPACE_KEY,JSON.stringify(workspace));const restored=loadWorkspace(store,'unused',id);
  assert.equal(restored.activeId,first);assert.equal(restored.files.find(f=>f.id===second).doc,'print 2');
  assert.equal(restored.files.find(f=>f.id===second).title,'Second file');
});
test('new files are blank and use distinct default titles',()=>{
  const workspace=loadWorkspace(storage(),'example',id);
  assert.equal(addFile(workspace,id).title,'Untitled algorithm 2');
  assert.equal(addFile(workspace,id).title,'Untitled algorithm 3');assert.equal(currentFile(workspace).doc,'');
});
test('deletion preserves other files and selects a neighbour for the active file',()=>{
  const workspace=loadWorkspace(storage(),'original',id),first=workspace.activeId;
  const second=addFile(workspace,id).id;const third=addFile(workspace,id).id;
  removeFile(workspace,second,id);assert.equal(workspace.activeId,third);
  removeFile(workspace,third,id);assert.equal(workspace.activeId,first);assert.equal(currentFile(workspace).doc,'original');
  removeFile(workspace,first,id);assert.equal(workspace.files.length,1);assert.equal(currentFile(workspace).doc,'');
});
test('unreadable saved data is not overwritten with an empty workspace',()=>{
  const store=storage({[WORKSPACE_KEY]:'{invalid'});
  assert.throws(()=>loadWorkspace(store,'example',id));assert.equal(store.getItem(WORKSPACE_KEY),'{invalid');
});
test('import preserves contents, normalises line endings, and never replaces an existing file',()=>{
  const workspace=loadWorkspace(storage(),'original',id);
  const first=importFile(workspace,'Search.pseudo','\uFEFFx ← 1\r\nprint x',id);
  const second=importFile(workspace,'Search.pseudo','print "different"',id);
  assert.equal(first.title,'Search');assert.equal(first.doc,'x ← 1\nprint x');
  assert.equal(second.title,'Search (2)');assert.equal(workspace.files[0].doc,'original');
  assert.equal(workspace.files.length,3);assert.equal(workspace.activeId,second.id);
});
test('import rejects invalid files without changing the workspace',()=>{
  const workspace=loadWorkspace(storage(),'original',id), before=JSON.stringify(workspace);
  assert.throws(()=>importFile(workspace,'bad.exe','code',id));
  assert.throws(()=>importFile(workspace,'bad.pseudo','\0binary',id));
  assert.equal(JSON.stringify(workspace),before);
});
