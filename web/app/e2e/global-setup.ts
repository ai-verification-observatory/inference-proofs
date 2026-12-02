import { oldTree } from './site';

/* the old app's files, read from git once: the specification served by a run against it, and the one the sweep
   (sweep.spec.ts) lays out beside the rewrite in every run */
export default function setup(): void {
  oldTree();
}
