import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {Worker as ThreadWorker} from 'node:worker_threads';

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
  const workers=new Set();
  globalThis.Worker=class {
    constructor(){this.thread=new ThreadWorker(new URL('./worker-harness.mjs',import.meta.url));workers.add(this);this.thread.on('message',data=>this.onmessage?.({data}));this.thread.on('error',error=>this.onerror?.({message:error.message}));}
    postMessage(data){this.thread.postMessage(data);}
    terminate(){workers.delete(this);return this.thread.terminate();}
  };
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
  const waitFor=async predicate=>{const until=Date.now()+10000;while(!predicate()&&Date.now()<until)await new Promise(r=>setTimeout(r,20));assert.ok(predicate(),'Expected UI state before timeout');};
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
      setDoc('procedure increment(byref value):');key('Enter');assert.equal(contents(),'procedure increment(byref value):\n    ');
      setDoc('procedure increment(byref value)\n    value ← value + 1\n    endprocedure');key('Enter');assert.equal(contents(),'procedure increment(byref value)\n    value ← value + 1\nendprocedure\n');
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
    await t.test('Run executes a graph example in a worker and exposes navigable traces',async()=>{
      $('example-picker').value="Prim's algorithm";$('example-picker').dispatchEvent(new window.Event('change'));
      $('run-code').click();await waitFor(()=>$('run-status').textContent.startsWith('Finished'));
      assert.match($('console-lines').textContent,/MST weight: 10/);assert.equal($('graph-view').querySelectorAll('circle').length,5);
      assert.equal($('trace-tab').getAttribute('aria-selected'),'true');assert.ok(document.querySelector('.cm-executingLine'));
      const last=$('trace-counter').textContent;$('trace-first').click();assert.match($('trace-counter').textContent,/^1 \/ /);$('trace-next').click();assert.match($('trace-counter').textContent,/^2 \/ /);$('trace-last').click();assert.equal($('trace-counter').textContent,last);
    });
    await t.test('console input resumes the worker; errors show source lines',async()=>{
      setDoc('input n\nprint n * 3');$('run-code').click();await waitFor(()=>$('run-status').textContent==='Waiting for input');
      assert.equal($('close-output').disabled,true);$('input-value').value='4';$('console-input').dispatchEvent(new window.Event('submit',{cancelable:true}));
      await waitFor(()=>$('run-status').textContent.startsWith('Finished'));assert.ok([...document.querySelectorAll('.console-line.output')].some(e=>e.textContent==='12'));
      setDoc('x ← 1\nprint missing');$('run-code').click();await waitFor(()=>$('run-status').textContent==='Error');assert.match(document.querySelector('.console-line.error').textContent,/Line 2: Unknown variable/);
    });
    await t.test('Stop and switching files terminate the active worker',async()=>{
      setDoc('while true\nend while');$('run-code').click();$('stop-code').click();assert.equal($('run-status').textContent,'Stopped');assert.equal($('run-code').disabled,false);
      setDoc('input n');$('run-code').click();await waitFor(()=>$('run-status').textContent==='Waiting for input');rows()[0].click();assert.equal(document.querySelector('.runtime-panel').hidden,true);assert.equal(workers.size,0);
    });
    await t.test('user-written graph function gets a generated call without replacing the code',async()=>{
      const ownCode='define edgeTotal(network):\n    total ← 0\n    for edge in edges(network):\n        total ← total + edge[3]\n        selectEdge(network, edge[1], edge[2])\n    return total';
      setDoc(ownCode);$('run-code').click();await waitFor(()=>$('run-status').textContent.startsWith('Finished'));
      document.querySelector('.console-graph-action').click();assert.equal($('graph-setup').open,true);
      assert.equal($('graph-algorithm').value,'user:edgeTotal');assert.equal($('graph-create').disabled,true);
      $('graph-edges').value='A B 4\nB C 3';$('graph-edges').dispatchEvent(new window.Event('input'));
      $('graph-append').click();assert.equal($('graph-setup').open,false);assert.ok(contents().startsWith(ownCode));assert.match(contents(),/print edgeTotal\(G\)/);
      $('run-code').click();await waitFor(()=>$('run-status').textContent.startsWith('Finished'));
      assert.ok([...document.querySelectorAll('.console-line.output')].some(row=>row.textContent==='7'));
      assert.equal($('graph-view').querySelectorAll('circle').length,3);
      $('graph-setup-open').click();const ids=[...document.querySelectorAll('[id]')].map(el=>el.id);assert.equal(ids.length,new Set(ids).size);$('graph-setup-close').click();
    });
    await t.test('graph setup validates before creating a separate runnable file',async()=>{
      const before=contents(),count=rows().length;$('graph-setup-open').click();$('graph-algorithm').value='prim';$('graph-algorithm').dispatchEvent(new window.Event('change'));
      $('graph-edges').value='A B invalid';$('graph-edges').dispatchEvent(new window.Event('input'));assert.equal($('graph-create').disabled,true);assert.match($('graph-setup-error').textContent,/line 1/);assert.equal(rows().length,count);
      $('graph-edges').value='A B 4\nB C 3';$('graph-edges').dispatchEvent(new window.Event('input'));$('graph-setup-form').dispatchEvent(new window.Event('submit',{cancelable:true}));
      assert.equal(rows().length,count+1);assert.match(contents(),/print prim\(G, "A"\)/);
      const saved=JSON.parse(localStorage.getItem('pseudocode-studio.v2'));assert.ok(saved.files.some(file=>file.doc===before));
      $('run-code').click();await waitFor(()=>$('run-status').textContent.startsWith('Finished'));assert.match($('console-lines').textContent,/totalWeight: 7/);
    });
    await t.test('blank-file custom code runs with input and global shortcuts; editing marks results stale',async()=>{
      $('new-file').click();setDoc('define factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\ninput value\nprint factorial(value)');
      const f5=()=>document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'F5',bubbles:true,cancelable:true}));
      f5();await waitFor(()=>$('run-status').textContent==='Waiting for input');f5();assert.equal($('run-status').textContent,'Waiting for input');
      $('input-value').value='5';$('console-input').dispatchEvent(new window.Event('submit',{cancelable:true}));await waitFor(()=>$('run-status').textContent.startsWith('Finished'));assert.ok([...document.querySelectorAll('.console-line.output')].some(row=>row.textContent==='120'));
      setDoc('print 6');assert.equal($('trace-stale').hidden,false);$('trace-tab').click();$('trace-prev').click();assert.equal(document.querySelector('.cm-executingLine'),null);
      $('trace-tab').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));assert.equal($('console-tab').getAttribute('aria-selected'),'true');
      f5();await waitFor(()=>$('run-status').textContent.startsWith('Finished'));assert.equal($('trace-stale').hidden,true);assert.ok([...document.querySelectorAll('.console-line.output')].some(row=>row.textContent==='6'));
    });
  } finally {window.dispatchEvent(new window.Event('pagehide'));for(const worker of workers)await worker.terminate();view.destroy();dom.window.close();}
});
