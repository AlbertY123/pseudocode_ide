export const SYMBOLS = { '<-':'←', '<=':'≤', '>=':'≥', '!=':'≠', '<>':'≠' };

// Keep literal strings and comments exactly as the author types them.
export function inLiteral(text) {
  let quote = null;
  for (let i=0; i<text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else {
      if (c === '"' || c === "'") quote = c;
      else if (c === '#' || (c === '/' && text[i+1] === '/')) return true;
    }
  }
  return !!quote;
}

export function opensBlock(text) {
  return /^(if\b.*(?:\bthen|:)|else(?:\s+if\b.*(?:\bthen|:)|:)?|(?:elseif|elif)\b.*(?:\bthen|:)|for\b.+|while\b.+|(?:define|function|procedure)\b.+|repeat:?|case\b.+)\s*(?:\/\/.*)?$/i.test(text.trim());
}
export function closesBlock(text) {
  return /^(end\s*(?:if|for|while|function|procedure|define|case|repeat)\b|else\b|elseif\b|elif\b|until\b)/i.test(text.trim());
}

export function nextIndent(before, after = '', size = 4) {
  const base = before.match(/^ */)[0].length;
  return Math.max(0, base + (opensBlock(before) ? size : 0) - (closesBlock(after) ? size : 0));
}

export const initialDocument = `// Find the largest number in a list.

numbers ← [12, 8, 24, 16, 3]
largest ← numbers[1]

for i from 2 to 5
    if numbers[i] > largest then
        largest ← numbers[i]
    end if
end for

print largest
`;

export const keywords = new Set('algorithm input print output read write display if then else elseif elif end for each all in from to downto step while do define function procedure call byref byval ref return repeat until case of otherwise and or xor not is empty new mod div true false null nil none emptyset infinity inf break continue exit let swap union intersection difference lightest edge endpoint exactly one with'.split(' '));

export const streamParser = {
  name: 'vcaa-pseudocode',
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match('//') || stream.match('#')) { stream.skipToEnd(); return 'comment'; }
    if (stream.match(/"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?/)) return 'string';
    if (stream.match(/\b\d+(?:\.\d+)?\b/)) return 'number';
    if (stream.match(/[a-zA-Z_]\w*/)) {
      const word = stream.current().toLowerCase();
      if (word === 'true' || word === 'false') return 'bool';
      if (keywords.has(word)) return 'keyword';
      if (stream.match(/^\s*\(/, false)) return 'variableName.function';
      return 'variableName';
    }
    if (stream.match(/[←→≤≥≠∈∉∪∩∧∨¬∅=<>+*/^×÷−-]/)) return 'operator';
    stream.next(); return null;
  },
  languageData: { commentTokens: {line:'//'} }
};
