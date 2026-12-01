/* the commit a prover was run at, its first seven characters */
export function Commit({ commit }: { commit: string }) {
  return (
    <>
      <span className="ipc-cw">commit </span>
      {commit}
    </>
  );
}
