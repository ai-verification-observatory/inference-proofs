import { oldTree, TARGET } from './site';

export default function setup(): void {
  if (TARGET === 'old') oldTree();
}
