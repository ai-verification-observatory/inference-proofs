/* The end of an exhaustive switch over a union: `default: return assertNever(x)`. The compiler refuses the call while
   a case is left out (x is not `never` then); at run time it throws on a value the types did not allow (data that
   escaped its schema). */
export function assertNever(x: never): never {
  throw new Error(`a case the types do not allow: ${JSON.stringify(x)}`);
}
