import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';

test('editor integration: files, keyboard editing, import, undo and search',async t=>{
  const html=await fs.readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  const dom=new JSDOM(html,{url:'http://localhost/pseudocode_ide/',pretendToBeVisual:true});
  const {window}=dom;
  for(const key of ['window','Window','document','navigator','MutationObserver','HTMLElement','Node','DOMRect','getComputedStyle','localStorage']) {
    Object.defineProperty(globalThis,key,{value:key==='getComputedStyle'?window.getComputedStyle.bind(window):window[key],configurable:true});
  }
  globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);
  globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
  globalThis.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});
  window.Range.prototype.getClientRects=()=>[];
  window.Range.prototype.getBoundingClientRect=()=>new window.DOMRect();
  window.HTMLElement.prototype.getBoundingClientRect=()=>new window.DOMRect(0,0,800,500);
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'));};
  window.localStorage.setItem('pseudocode-studio.v1',JSON.stringify({title:'Original',doc:'print 1'}));
  const {EditorView}=await import('@codemirror/view');
  await import('../src/app.js');
  const $=id=>window.document.getElementById(id);
  const view=EditorView.findFromDOM(window.document.querySelector('.cm-editor'));
  const contents=()=>view.state.doc.toString();
  const rows=()=>Array.from(document.querySelectorAll('.file-select'));
  const setDoc=text=>view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text},selection:{anchor:text.length},userEvent:'input'});
  const rename=text=>{$('document-title').value=text;$('document-title').dispatchEvent(new window.Event('input'));};
  const key=(key,code=key)=>view.contentDOM.dispatchEvent(new window.KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true}));
  const importFiles=async files=>{
    Object.defineProperty($('file-picker'),'files',{value:files,configurable:true});
    $('file-picker').dispatchEvent(new window.Event('change'));
    for(let i=0;i<100&&$('open-file').disabled;i++)await new Promise(r=>setTimeout(r,10));
    assert.equal($('open-file').disabled,false);
  };
  try {
    await t.test('existing document migrates and markup has no duplicate IDs',()=>{
      assert.equal(contents(),'print 1');assert.equal($('document-title').value,'Original');
      const ids=Array.from(document.querySelectorAll('[id]'),el=>el.id);assert.equal(ids.length,new Set(ids).size);
    });
    await t.test('switching immediately after edits retains code and separate undo history',()=>{
      setDoc('print 10');$('new-file').click();rename('Second');setDoc('print 20');
      rows()[0].click();assert.equal(contents(),'print 10');$('undo').click();assert.equal(contents(),'print 1');
      rows()[1].click();assert.equal(contents(),'print 20');$('undo').click();assert.equal(contents(),'');$('redo').click();assert.equal(contents(),'print 20');
      const saved=JSON.parse(localStorage.getItem('pseudocode-studio.v2'));
      assert.equal(saved.files[0].doc,'print 1');
    });
    await t.test('Tab indents and Enter retains block indentation',()=>{
      setDoc('');view.focus();key('Tab');assert.equal(contents(),'    ');
      setDoc('if x > 0 then');key('Enter');assert.equal(contents(),'if x > 0 then\n    ');
    });
    await t.test('typed assignment shortcut converts, but strings do not',()=>{
      setDoc('x <');
      const handler=view.state.facet(EditorView.inputHandler);
      assert.ok(handler.some(fn=>fn(view,3,3,'-')));assert.equal(contents(),'x ←');
      setDoc('print "<');assert.equal(handler.some(fn=>fn(view,8,8,'-')),false);
    });
    await t.test('Open imports multiple files without overwriting duplicate names',async()=>{
      const file=(name,text)=>({name,size:text.length,arrayBuffer:async()=>new TextEncoder().encode(text).buffer});
      await importFiles([file('Example.pseudo','x ← 3\r\nprint x'),file('Example.pseudo','print 8')]);
      assert.equal(rows().length,4);assert.equal($('document-title').value,'Example (2)');assert.equal(contents(),'print 8');
      rows()[2].click();assert.equal(contents(),'x ← 3\nprint x');
      await importFiles([file('bad.exe','no'),file('binary.pseudo','\0no')]);
      assert.equal(rows().length,4);assert.equal($('import-error-dialog').open,true);$('import-error-close').click();
    });
    await t.test('Find opens the real CodeMirror search panel',()=>{
      $('find').click();assert.ok(document.querySelector('.cm-search input[main-field]'));
    });
    await t.test('deleting another file preserves the active buffer',()=>{
      const before=contents();document.querySelector('.file-delete').click();assert.equal($('delete-dialog').open,true);
      $('delete-confirm').click();assert.equal(contents(),before);assert.equal(rows().length,3);
    });
  } finally {window.dispatchEvent(new window.Event('pagehide'));view.destroy();dom.window.close();}
});
