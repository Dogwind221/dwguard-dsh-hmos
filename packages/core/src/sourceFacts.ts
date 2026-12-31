/** Deliberately narrow ArkTS facts. Never evaluate the program or infer runtime success. */
export interface ExpectedCall {
  event?: string;
  callee: string;
  value: string;
}

interface Token { text: string; start: number; end: number; literal?: boolean }

/** Hide examples in comments and literal text without changing line or column numbers.
 * Keep only module specifiers needed by the import rules. */
export function ruleSource(text:string):string {
  const ignored=/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60/g;
  return text.replace(ignored,(s:string)=> /^["']@ohos[./][\w./-]+["']$/.test(s)?s:s.replace(/[^\n\r]/g,' '));
}

/** Preserve offsets and string boundaries. Unknown templates and regex bodies aren't code evidence. */
function tokens(text: string) {
  const out: Token[] = [];
  const lex = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|\/(?:\\.|[^/\n\\])+\/[a-z]*|[\p{L}\p{N}_$]+|=>|\S/gu;
  for (const match of text.matchAll(lex)) {
    const s = match[0];
    if (s.startsWith('/') && s.length > 1 || s.startsWith('\x60')) continue;
    out.push({text:s, start:match.index!, end:match.index!+s.length, literal:/^['"]/.test(s)});
  }
  return out;
}

/** The entire quote must be present as code, and contain the actual token or literal. */
export function grounded(text: string, line: number, quote: string, actual: string) {
  const lines=text.split('\n');
  const start=lines.slice(0,line-1).reduce((n,s)=>n+s.length+1,0);
  const row=lines[line-1] ?? '';
  const parts=tokens(text).filter(t=>t.start>=start && t.end<=start+row.length);
  for (const [i,t] of parts.entries()) {
    if (!text.startsWith(quote,t.start)) continue;
    const end=t.start+quote.length;
    let prev=t.start, valid=false;
    for (let k=i; k<parts.length; k++) {
      const p=parts[k]!;
      if (p.end>end || text.slice(prev,p.start).trim()) break;
      if (p.text===actual || (p.literal && p.text.slice(1,-1)===actual)) valid=true;
      if (p.end===end && (valid || quote===actual)) return true;
      prev=p.end;
    }
  }
  return false;
}

/** Only infer the documented literal requirement form. Other prose stays reviewer judgement. */
export function inferredCall(requirement: string): ExpectedCall | undefined {
  const m=/将字符串\s+([^\s，。；]+)\s+传给\s+([A-Za-z_$][\w$]*)/.exec(requirement);
  if (!m) return;
  return {callee:m[2]!,value:m[1]!,...(/点击回调/.test(requirement)?{event:'onClick'}:{})};
}

export interface CallFact extends ExpectedCall {
  actual?: string;
  line?: number;
  status: 'verified'|'failed'|'unverified';
  message: string;
}

/** Match one direct literal call, optionally inside a named zero-argument arrow handler. */
export function checkCall(text: string, rule: ExpectedCall): CallFact {
  const stream=tokens(text);
  const at=(i:number)=>stream[i]?.text;
  const found: Token[]=[];
  let candidates=0;
  for (let i=0;i<stream.length;i++) {
    if (at(i)!==(rule.event ?? rule.callee) || at(i+1)!=='(') continue;
    let k=i;
    if (rule.event) {
      if (at(i-1)!=='.') continue;
      candidates++;
      if (at(i+2)!=='(' || at(i+3)!==')' || at(i+4)!=='=>') continue;
      k=i+5;
      const block=at(k)==='{';
      if (block) k++;
      if (at(k)==='this' && at(k+1)==='.') k+=2;
      if (at(k)!==rule.callee || at(k+1)!=='(') continue;
      let close=k+4;
      if (block) {
        if (at(close)===';') close++;
        if (at(close++)!=='}') continue;
      }
      if (at(close)!==')') continue;
    } else {
      if (at(k-1)==='function' || at(k+3)===':' || (at(k+2)===')' && [':','{'].includes(at(k+3) ?? ''))) continue;
      candidates++;
    }
    const arg=stream[k+2];
    if (arg?.literal && !arg.text.includes('\\') && at(k+3)===')') found.push(arg);
  }
  const arg=found[0], target=(rule.event ? rule.event+' → ' : '')+rule.callee;
  if (!arg || found.length!==1 || candidates!==1)
    return {...rule,status:'unverified',message:target+' 无法唯一定位直接调用及字符串实参，请拆分检查或使用完整流程。'};
  const line=text.slice(0,arg.start).split('\n').length, actual=arg.text.slice(1,-1);
  return {...rule,line,actual,status:actual===rule.value?'verified':'failed',
    message:target+' 第 '+line+' 行，期望「'+rule.value+'」，实际「'+actual+'」。'};
}
