const MAX_FILES=100, MAX_FILE_BYTES=32000;
const record=(v)=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function validVirtualPath(p){return typeof p==='string'&&p.length<=180&&p.startsWith('/')&&p!=='/'&&!p.endsWith('/')&&!p.includes('\\')&&!/[\\u0000-\\u001f\\u007f]/.test(p)&&p.split('/').every(x=>x!=='.'&&x!=='..')&&p.replace(/\\/g,'/')===p;}
export function buildRestorePreview(backup,currentState,{generatedAt=new Date()}={}){
 if(!record(backup)||backup.product!=='Digital Computer OS'||![1,2].includes(backup.schemaVersion)||!record(backup.state)||!record(backup.state.files))throw new Error('Backup format is invalid or unsupported.');
 if(!record(currentState)||!record(currentState.files))throw new Error('Current simulator state is invalid.');
 const source=backup.state.files, current=currentState.files, sourceNames=Object.keys(source), currentNames=Object.keys(current);
 if(sourceNames.length>MAX_FILES)throw new Error('Backup exceeds the virtual file count limit.');
 const invalid=[], oversized=[];
 for(const name of sourceNames){if(!validVirtualPath(name))invalid.push(name);if(typeof source[name]!=='string')invalid.push(name);else if(Buffer.byteLength(source[name])>MAX_FILE_BYTES)oversized.push(name);}
 if(invalid.length)throw new Error('Backup contains invalid virtual paths or file values.');
 if(oversized.length)throw new Error('Backup contains oversized virtual files.');
 const added=sourceNames.filter(n=>!Object.hasOwn(current,n)), replaced=sourceNames.filter(n=>Object.hasOwn(current,n)&&current[n]!==source[n]), unchanged=sourceNames.filter(n=>Object.hasOwn(current,n)&&current[n]===source[n]), removed=currentNames.filter(n=>!Object.hasOwn(source,n));
 return {previewVersion:1,generatedAt:generatedAt.toISOString(),mode:'preview-only',restoreAllowed:false,source:{schemaVersion:backup.schemaVersion,exportedAt:backup.exportedAt??null,fileCount:sourceNames.length},destination:{fileCount:currentNames.length},changes:{newFiles:added,replacements:replaced,unchanged,filesNotInBackup:removed},summary:{newFiles:added.length,replacements:replaced.length,unchanged:unchanged.length,filesNotInBackup:removed.length,sourceFileCount:sourceNames.length},warnings:removed.length?['Preview identifies files currently present but absent from the backup. This preview does not delete them.']:[],steps:['Validate backup structure and file limits','Compare source virtual files with current virtual files','Review listed changes and conflicts','No changes are performed by this preview']};
}
