/* the standing, as a chip: green when the prover passed */
export function Chip({ passed, word }: { passed: boolean; word: string }) {
  return <span className={`ipc-chip ${passed ? 'is-green' : 'is-hollow'}`}>{word}</span>;
}
