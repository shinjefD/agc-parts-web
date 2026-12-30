/**
 * Split a SQL migration file into top-level statements while respecting
 * quotes, comments and PostgreSQL dollar-quoted function bodies.
 */
export function splitSqlStatements(input: string): string[] {
  const statements: string[] = [];
  let current = "";
  let i = 0;

  const push = () => {
    const trimmed = current.trim();
    if (trimmed) statements.push(trimmed);
    current = "";
  };

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (ch === "-" && next === "-") {
      const newline = input.indexOf("\n", i + 2);
      const end = newline === -1 ? input.length : newline + 1;
      current += input.slice(i, end);
      i = end;
      continue;
    }

    if (ch === "/" && next === "*") {
      let depth = 1;
      let j = i + 2;
      while (j < input.length && depth > 0) {
        if (input[j] === "/" && input[j + 1] === "*") {
          depth++;
          j += 2;
        } else if (input[j] === "*" && input[j + 1] === "/") {
          depth--;
          j += 2;
        } else {
          j++;
        }
      }
      current += input.slice(i, j);
      i = j;
      continue;
    }

    if (ch === "'") {
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === "'") {
          if (input[j + 1] === "'") {
            j += 2;
            continue;
          }
          j++;
          break;
        }
        j++;
      }
      current += input.slice(i, j);
      i = j;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === '"') {
          if (input[j + 1] === '"') {
            j += 2;
            continue;
          }
          j++;
          break;
        }
        j++;
      }
      current += input.slice(i, j);
      i = j;
      continue;
    }

    if (ch === "$") {
      const match = /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(input.slice(i));
      if (match) {
        const tag = match[0];
        const close = input.indexOf(tag, i + tag.length);
        const end = close === -1 ? input.length : close + tag.length;
        current += input.slice(i, end);
        i = end;
        continue;
      }
    }

    if (ch === ";") {
      push();
      i++;
      continue;
    }

    current += ch;
    i++;
  }

  push();
  return statements;
}
