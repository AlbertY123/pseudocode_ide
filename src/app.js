import { EditorState, Prec, Transaction, StateEffect, StateField } from '@codemirror/state';
import { EditorView, Decoration, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, rectangularSelection, highlightSpecialChars, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore, toggleComment, undo, redo, undoDepth, redoDepth } from '@codemirror/commands';
import { StreamLanguage, syntaxHighlighting, HighlightStyle, indentUnit, bracketMatching } from '@codemirror/language';
import { autocompletion, completionKeymap, snippetCompletion, snippet, nextSnippetField, prevSnippetField, hasNextSnippetField, hasPrevSnippetField, closeBrackets, closeBracketsKeymap, startCompletion } from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches, openSearchPanel } from '@codemirror/search';
import { tags } from '@lezer/highlight';
import { SYMBOLS, inLiteral, nextIndent, opensBlock, closesBlock, streamParser, keywords, initialDocument } from './language.js';
import { WORKSPACE_KEY, loadWorkspace, currentFile, updateFile, addFile, removeFile, importFile } from './workspace.js';
import {setupRunner} from './runner-ui.js';
import {EXAMPLES} from './examples.js';
import {setupGraphBuilder} from './graph-setup.js';

const $ = (id) => document.getElementById(id);
let workspace, storageAvailable = true;
try { workspace = loadWorkspace(localStorage, initialDocument); }
catch {
  storageAvailable = false;
  workspace = {version:2,files:[{id:crypto.randomUUID(),title:'Untitled algorithm',doc:''}]};
  workspace.activeId = workspace.files[0].id;
}
const editorStates = new Map(), scrollPositions = new Map();
$('document-title').value = currentFile(workspace).title;
let saveTimer, toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 2600); }
function fileName() { return ($('document-title').value.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.pseudo$/i,'').replace(/[. ]+$/,'') || 'untitled') + '.pseudo'; }
function save() {
  clearTimeout(saveTimer);
  updateFile(workspace, $('document-title').value, view.state.doc.toString());
  try {
    if (!storageAvailable) throw new Error('Storage unavailable');
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspace)); $('save-state').textContent = 'Saved on this device';
  }
  catch { $('save-state').textContent = 'Not saved — download a copy'; }
}
function scheduleSave() { $('save-state').textContent = 'Saving…'; clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }
function updateStatus(state) {
  const p = state.selection.main.head, line = state.doc.lineAt(p);
  $('cursor-position').textContent = `Ln ${line.number}, Col ${p-line.from+1}`;
  $('line-count').textContent = `${state.doc.lines} ${state.doc.lines === 1 ? 'line' : 'lines'}`;
  $('undo').disabled=undoDepth(state)===0;
  $('redo').disabled=redoDepth(state)===0;
}

const templates = {
  if: 'if ${condition} then\n\t${statement}\nend if',
  'if else': 'if ${condition} then\n\t${statement}\nelse\n\t${alternative}\nend if',
  for: 'for ${i} from ${1} to ${n}\n\t${statement}\nend for',
  while: 'while ${condition}\n\t${statement}\nend while',
  define: 'define ${function_name}(${input}):\n\t${statement}\n\treturn ${result}',
  procedure: 'procedure ${name}(byref ${value}):\n\t${statement}',
  'for each': 'for ${item} in ${items}\n\t${statement}\nend for',
  graph: 'graph([["${A}", "${B}", ${1}]], false)'
};
const details = {if:'Decision','if else':'Two branches',for:'Counted loop',while:'Condition loop',define:'Function',procedure:'Procedure with a reference parameter','for each':'Iterate a collection',graph:'Weighted graph'};
const snippetOptions = Object.entries(templates).map(([label,template]) => snippetCompletion(template, {label,type:'keyword',detail:details[label],boost:3}));
function completions(context) {
  const line = context.state.doc.lineAt(context.pos);
  if (inLiteral(line.text.slice(0, context.pos-line.from))) return null;
  const word = context.matchBefore(/[a-zA-Z_]\w*/);
  if (!word && !context.explicit) return null;
  const variables = new Set((context.state.doc.toString().match(/\b[a-zA-Z_]\w*\b/g) || []).filter(w => !keywords.has(w.toLowerCase())));
  return {from:word ? word.from : context.pos, options:[...snippetOptions,
    ...['input','print','return','then','else','end if','end for','end while','from','to','and','or','not','true','false','infinity','break','continue'].map(label => ({label,type:'keyword'})),
    ...['prim','kruskal','bfs','dfs','dijkstra','bellmanFord','floydWarshall','transitiveClosure','pageRank','topologicalSort','vertices','edges','neighbours','weight','addVertex','addEdge','removeEdge','visit','selectEdge','trace','length','contains','append','list','array','matrix','record','queue','stack','push','pop','enqueue','dequeue','peek','set','add','remove','map','keys','sort','reverse','range','priorityQueue','min_priority_queue','extractMin','decreaseKey','isEmpty','edge','random_node','node_count','lightestEdge','outsideEndpoint'].map(label=>({label,type:'function'})),
    ...[...variables].filter(w => w !== word?.text).slice(0,150).map(label => ({label,type:'variable',boost:-2}))], validFor:/^\w*$/};
}

function enter(view) {
  const {state} = view, selection = state.selection.main, line = state.doc.lineAt(selection.from);
  let before = state.doc.sliceString(line.from,selection.from), after = state.doc.sliceString(selection.to,state.doc.lineAt(selection.to).to);
  let from = selection.from, insert;
  // A closing keyword aligns with its opening block when Enter is pressed.
  if (closesBlock(before) && /^\s*(end\s*(if|for|while|function|procedure|define)|else|elseif|elif|until)\b/i.test(before)) {
    const kind = /^\s*(?:end\s*)?(if|for|while|elseif|else|elif|until|function|procedure|define)/i.exec(before)?.[1]?.toLowerCase();
    const opening = ['else','elseif','elif'].includes(kind) ? 'if' : kind === 'until' ? 'repeat' : ['function','procedure','define'].includes(kind) ? '(?:define|function|procedure)' : kind;
    let depth = 0;
    for(let n=line.number-1;n>=1;n--) {
      const candidate=state.doc.line(n).text;
      if(new RegExp('^\\s*end\\s*'+opening+'\\b','i').test(candidate)) depth++;
      if(new RegExp('^\\s*'+opening+'\\b','i').test(candidate)) {
        if(depth) depth--; else { before = candidate.match(/^ */)[0]+before.trimStart(); from=line.from; break; }
      }
    }
  }
  const indent = nextIndent(before, after);
  if (opensBlock(before) && closesBlock(after)) {
    insert = '\n'+' '.repeat((before.match(/^ */)[0].length)+4)+'\n'+' '.repeat(before.match(/^ */)[0].length);
    view.dispatch({changes:{from:selection.from,to:selection.to,insert},selection:{anchor:selection.from+1+before.match(/^ */)[0].length+4},scrollIntoView:true,userEvent:'input'});
  } else {
    insert=(from===line.from?before:'')+'\n'+' '.repeat(indent);
    view.dispatch({changes:{from,to:selection.to,insert},selection:{anchor:from+insert.length},scrollIntoView:true,userEvent:'input'});
  }
  return true;
}
function tab(view) {
  if (hasNextSnippetField(view.state)) return nextSnippetField(view);
  const s=view.state.selection.main;
  if(!s.empty) return indentMore(view);
  const col=s.head-view.state.doc.lineAt(s.head).from;
  view.dispatch(view.state.replaceSelection(' '.repeat(4-col%4)),{scrollIntoView:true,userEvent:'input'}); return true;
}
const symbolInput = EditorView.inputHandler.of((view,from,to,text) => {
  if (view.composing || text.length!==1 || from!==to || from===0 || view.state.selection.ranges.length!==1) return false;
  const line=view.state.doc.lineAt(from), prefix=view.state.doc.sliceString(line.from,from);
  if (inLiteral(prefix)) return false;
  const symbol=SYMBOLS[prefix.slice(-1)+text];
  if(!symbol) return false;
  view.dispatch({changes:{from:from-1,to,insert:symbol},selection:{anchor:from},scrollIntoView:true,annotations:Transaction.userEvent.of('input.type')}); return true;
});

const palette = HighlightStyle.define([
  {tag:tags.keyword,color:'#8765bd'}, {tag:tags.comment,color:'#9b9aa8',fontStyle:'italic'},
  {tag:tags.string,color:'#658d79'}, {tag:tags.number,color:'#bb8655'}, {tag:tags.bool,color:'#b17c4c'},
  {tag:tags.operator,color:'#7b719c'}, {tag:tags.function(tags.variableName),color:'#56899c'}, {tag:tags.variableName,color:'#51515f'}
]);
const traceLine=StateEffect.define();
const traceDecoration=StateField.define({create:()=>Decoration.none,update(value,tr){if(tr.docChanged)value=Decoration.none;for(const effect of tr.effects)if(effect.is(traceLine))value=effect.value==null?Decoration.none:Decoration.set([Decoration.line({class:'cm-executingLine'}).range(tr.state.doc.line(effect.value).from)]);return value;},provide:field=>EditorView.decorations.from(field)});
const theme = EditorView.theme({
  '&':{height:'100%',fontSize:'15px',color:'#51515f'},
  '.cm-scroller':{fontFamily:'"IBM Plex Mono", Consolas, monospace',lineHeight:'1.95',overflow:'auto'},
  '.cm-content':{padding:'16px 0 90px',caretColor:'#7959bf',minHeight:'100%'},
  '.cm-line':{padding:'0 28px 0 15px'},
  '.cm-gutters':{background:'#fbfbfc',color:'#9b98a5',border:'none',minWidth:'52px'},
  '.cm-gutterElement':{padding:'0 15px 0 15px!important'},
  '.cm-activeLine':{background:'#f8f6fd'}, '.cm-activeLineGutter':{background:'#f8f6fd',color:'#8e7ab8'},
  '&.cm-focused':{outline:'none'}, '.cm-cursor':{borderLeftColor:'#8060bd',borderLeftWidth:'2px'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection':{background:'#e8dff8!important'},
  '.cm-tooltip':{border:'1px solid #e4ddec',background:'#fff',borderRadius:'7px',boxShadow:'0 8px 28px #30254315',overflow:'hidden'},
  '.cm-tooltip-autocomplete>ul':{fontFamily:'"DM Sans",system-ui,sans-serif',fontSize:'14px'},
  '.cm-tooltip-autocomplete>ul>li':{padding:'7px 12px'},
  '.cm-tooltip-autocomplete>ul>li[aria-selected]':{background:'#f0eafa',color:'#6d4baa'},
  '.cm-completionDetail':{color:'#94879f',fontSize:'12px',fontStyle:'normal',marginLeft:'20px'},
  '.cm-placeholder':{color:'#b0a8bb'}, '.cm-matchingBracket':{background:'#ece4f8',outline:'1px solid #dbccec'},
  '.cm-snippetField':{background:'#eee8f6',borderRadius:'2px'},
  '@media(max-width:800px)':{'.cm-scroller':{fontSize:'14px'},'.cm-line':{paddingLeft:'8px'},'.cm-gutters':{minWidth:'40px'},'.cm-gutterElement':{padding:'0 9px!important'}}
});
$('loading').remove();
function createEditorState(doc) { return EditorState.create({doc,extensions:[
  lineNumbers(),highlightActiveLine(),highlightActiveLineGutter(),drawSelection(),highlightSpecialChars(),rectangularSelection(),history(),traceDecoration,
  StreamLanguage.define(streamParser),syntaxHighlighting(palette),indentUnit.of('    '),EditorState.tabSize.of(4),bracketMatching(),closeBrackets(),highlightSelectionMatches(),theme,
  placeholder('Type pseudocode here'),symbolInput,
  autocompletion({override:[completions],activateOnTyping:true,defaultKeymap:false,icons:false}),
  Prec.high(keymap.of([...completionKeymap,{key:'Tab',run:tab},{key:'Shift-Tab',run:v=>hasPrevSnippetField(v.state)?prevSnippetField(v):indentLess(v)},{key:'Enter',run:enter},{key:'Mod-s',run:()=>{save();toast('Saved on this device');return true;}},{key:'Mod-Shift-s',run:()=>{downloadFile();return true;}},{key:'Mod-o',run:()=>{$('file-picker').click();return true;}},{key:'Mod-Alt-n',run:()=>{newFile();return true;}},{key:'Mod-/',run:toggleComment},{key:'Ctrl-Space',run:startCompletion}])),
  keymap.of([{key:'F5',run:()=>{runner.run();return true;}},{key:'Shift-F5',run:()=>{runner.stop();return true;}},...closeBracketsKeymap,...defaultKeymap,...historyKeymap,...searchKeymap]),
  EditorView.contentAttributes.of({'aria-label':'Pseudocode editor',spellcheck:'false',autocapitalize:'off',autocorrect:'off','aria-describedby':'editor-help'}),
  EditorView.updateListener.of(update=>{if(update.docChanged) {scheduleSave();runner.sourceChanged();}updateStatus(update.state);})
]}); }
const view = new EditorView({parent:$('editor'),state:createEditorState(currentFile(workspace).doc)});
updateStatus(view.state);
const runner=setupRunner({onGraphSetup:()=>graphBuilder.open(),getSource:()=>{save();return {id:workspace.activeId,name:fileName(),code:view.state.doc.toString()};},showLine:(number,source,scroll=true)=>{
  if(number!=null&&(source?.id!==workspace.activeId||source?.code!==view.state.doc.toString()))return;
  const valid=number!=null&&number>=1&&number<=view.state.doc.lines?number:null;
  const effects=[traceLine.of(valid)];if(valid&&scroll)effects.push(EditorView.scrollIntoView(view.state.doc.line(valid).from,{y:'center'}));view.dispatch({effects});
}});
const graphBuilder=setupGraphBuilder({getCode:()=>view.state.doc.toString(),createFile:(name,code)=>{stashEditor();importFile(workspace,name+'.pseudo',code);showActiveFile();view.focus();},appendCode:code=>{const end=view.state.doc.length;view.dispatch({changes:{from:end,insert:(end?'\n\n':'')+code},selection:{anchor:end+(end?2:0)},scrollIntoView:true,userEvent:'input'});save();view.focus();}});
for(const name of Object.keys(EXAMPLES)){const option=document.createElement('option');option.value=name;option.textContent=name;$('example-picker').append(option);}
$('example-picker').addEventListener('change',event=>{const name=event.target.value;event.target.value='';if(!Object.hasOwn(EXAMPLES,name))return;stashEditor();importFile(workspace,name+'.pseudo',EXAMPLES[name]);showActiveFile();view.focus();});
const help=document.createElement('span');help.id='editor-help';help.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';help.textContent='Tab indents. Control Space opens suggestions. Escape followed by Tab moves focus out of the editor.';document.body.append(help);
$('document-title').addEventListener('input',()=>{currentFile(workspace).title=$('document-title').value;$('file-name').textContent=fileName();renderFiles();scheduleSave();});
$('file-name').textContent = fileName();
save();
renderFiles();
if(!storageAvailable) toast('Saved files could not be loaded. Existing data is unchanged; download any new work.');
window.addEventListener('pagehide',()=>{save();clearTimeout(toastTimer);runner.stop(false);$('toast').classList.remove('visible');});
document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
function toggleGuide(open) {
  $('guide').hidden = !open; $('guide-toggle').setAttribute('aria-expanded',String(open)); document.querySelector('.workspace').classList.toggle('guide-hidden',!open); view.requestMeasure();
}
$('guide-toggle').addEventListener('click',()=>toggleGuide($('guide').hidden));
$('guide-close').addEventListener('click',()=>{toggleGuide(false);$('guide-toggle').focus();});
if(matchMedia('(max-width:1280px)').matches)toggleGuide(false);
document.querySelectorAll('[data-symbol]').forEach(button=>button.addEventListener('click',()=>{view.dispatch(view.state.replaceSelection(button.dataset.symbol),{scrollIntoView:true,userEvent:'input'});view.focus();}));
document.querySelectorAll('[data-snippet]').forEach(button=>button.addEventListener('click',()=>{
  const s=view.state.selection.main,line=view.state.doc.lineAt(s.from);
  let template=templates[button.dataset.snippet];
  if(s.empty&&line.text.trim()&&s.from>line.from) template='\n'+template;
  snippet(template)(view,null,s.from,s.to);view.focus();
}));
$('copy').addEventListener('click',async()=>{
  try {await navigator.clipboard.writeText(view.state.doc.toString());toast('Pseudocode copied');}
  catch {toast('Clipboard unavailable. Select your code and press Ctrl+C.');view.focus();}
});
function downloadFile() {
  const url=URL.createObjectURL(new Blob([view.state.doc.toString()],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=fileName();a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Pseudocode downloaded');
}
$('download').addEventListener('click',downloadFile);
$('undo').addEventListener('click',()=>{undo(view);view.focus();});
$('redo').addEventListener('click',()=>{redo(view);view.focus();});
$('find').addEventListener('click',()=>{openSearchPanel(view);});
$('open-file').addEventListener('click',()=>$('file-picker').click());
let importing=false;
$('file-picker').addEventListener('change',async event=>{
  const files=Array.from(event.target.files || []);event.target.value='';
  if(!files.length || importing)return;
  importing=true;$('open-file').disabled=true;
  try {
    const results=await Promise.allSettled(files.map(async file=>{
      if(!/\.pseudo$/i.test(file.name))throw new Error(`${file.name}: expected a .pseudo file`);
      if(file.size>2*1024*1024)throw new Error(`${file.name}: exceeds the 2 MB limit`);
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if(text.includes('\0'))throw new Error(`${file.name}: not a text file`);
      return {name:file.name,text};
    }));
    // Capture the current editor after reading files, in case the author kept typing.
    stashEditor();let imported=0;const errors=[];
    for(const result of results) {
      if(result.status==='fulfilled') {importFile(workspace,result.value.name,result.value.text);imported++;}
      else errors.push(result.reason?.message || 'Could not read file');
    }
    if(imported){showActiveFile();view.focus();}
    if(errors.length){$('import-errors').textContent=errors.join('\n');$('import-error-dialog').showModal();}
    if(imported)toast(`Imported ${imported} ${imported===1?'file':'files'}`);
  } finally {importing=false;$('open-file').disabled=false;}
});
$('import-error-close').addEventListener('click',()=>$('import-error-dialog').close());
if(/Mac|iPhone|iPad/.test(navigator.platform))$('comment-key').textContent='⌘ /';

function stashEditor() {
  save();
  view.dispatch({effects:traceLine.of(null)});
  editorStates.set(workspace.activeId,view.state);
  scrollPositions.set(workspace.activeId,{top:view.scrollDOM.scrollTop,left:view.scrollDOM.scrollLeft});
}
function showActiveFile() {
  runner.reset();
  const file=currentFile(workspace);
  $('document-title').value=file.title;
  view.setState(editorStates.get(file.id) || createEditorState(file.doc));
  const scroll=scrollPositions.get(file.id) || {top:0,left:0};
  view.scrollDOM.scrollTop=scroll.top;view.scrollDOM.scrollLeft=scroll.left;
  $('file-name').textContent=fileName(); updateStatus(view.state);renderFiles();save();
}
function switchFile(id) {
  if(id===workspace.activeId || !workspace.files.some(file=>file.id===id)) return;
  stashEditor();workspace.activeId=id;showActiveFile();view.focus();
}
function renderFiles() {
  const list=$('file-list');list.replaceChildren();
  $('file-count').textContent=workspace.files.length;
  for(const file of workspace.files) {
    const row=document.createElement('div');row.className='file-row'+(file.id===workspace.activeId?' active':'');
    const button=document.createElement('button');button.type='button';button.className='file-select';
    button.setAttribute('aria-current',file.id===workspace.activeId?'true':'false');
    button.title=file.title || 'Untitled algorithm';
    const icon=document.createElement('span');icon.className='file-icon';icon.setAttribute('aria-hidden','true');icon.textContent='≡';
    const title=document.createElement('span');title.className='file-title';title.textContent=file.title || 'Untitled algorithm';
    button.append(icon,title);button.addEventListener('click',()=>switchFile(file.id));
    const remove=document.createElement('button');remove.type='button';remove.className='file-delete icon-button';
    remove.title='Delete file';remove.setAttribute('aria-label',`Delete ${file.title || 'Untitled algorithm'}`);
    remove.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>';
    remove.addEventListener('click',()=>requestDelete(file.id));row.append(button,remove);list.append(row);
  }
}
function newFile() {
  stashEditor();addFile(workspace);showActiveFile();$('document-title').focus();$('document-title').select();toast('New file created');
}
$('new-file').addEventListener('click',newFile);
let pendingDelete;
function requestDelete(id) {
  const file=workspace.files.find(file=>file.id===id);if(!file)return;
  pendingDelete=id;$('delete-file-name').textContent=file.title || 'Untitled algorithm';$('delete-dialog').showModal();
}
$('delete-cancel').addEventListener('click',()=>$('delete-dialog').close());
$('delete-confirm').addEventListener('click',()=>{
  if(!pendingDelete)return;
  stashEditor();removeFile(workspace,pendingDelete);editorStates.delete(pendingDelete);scrollPositions.delete(pendingDelete);
  $('delete-dialog').close();showActiveFile();view.focus();toast('File deleted');
});
$('delete-dialog').addEventListener('close',()=>{pendingDelete=null;});
