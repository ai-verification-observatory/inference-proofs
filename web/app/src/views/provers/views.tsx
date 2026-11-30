/* The Provers views (js/provers.js): ported in the views step. */
import { getRouteApi } from '@tanstack/react-router';

const home = getRouteApi('/');
export function Home() {
  const { meta } = home.useLoaderData();
  return (
    <div className="page">
      <h1 className="h1">{meta.title}</h1>
    </div>
  );
}
const axes = getRouteApi('/axes/{-$x}/{-$y}');
export function Axes() {
  const { meta } = axes.useLoaderData();
  return (
    <div className="page">
      <h1 className="h1">{meta.title}</h1>
    </div>
  );
}
const side = getRouteApi('/side/{-$a}/{-$b}');
export function Side() {
  const { meta } = side.useLoaderData();
  return (
    <div className="page">
      <h1 className="h1">{meta.title}</h1>
    </div>
  );
}
const notRun = getRouteApi('/not-run/{-$reason}');
export function NotRunView() {
  const { meta } = notRun.useLoaderData();
  return (
    <div className="page">
      <h1 className="h1">{meta.title}</h1>
    </div>
  );
}
const model = getRouteApi('/m/{-$id}');
export function Model() {
  const { meta } = model.useLoaderData();
  return (
    <div className="page">
      <h1 className="h1">{meta.title}</h1>
    </div>
  );
}
