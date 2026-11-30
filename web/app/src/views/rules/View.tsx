/* ported in the views step */
import { useMeta } from '../../frame/meta';

export function View() {
  const title = useMeta().title;
  return (
    <div className="page">
      <h1 className="h1">{title}</h1>
    </div>
  );
}
export function Autoresearch() {
  const title = useMeta().title;
  return (
    <div className="page">
      <h1 className="h1">{title}</h1>
    </div>
  );
}
