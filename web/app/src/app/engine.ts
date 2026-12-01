/* The engine of every move (app/spring.ts): react-spring's controller, in a chunk of its own that the page loads once
   it has loaded. Nothing else of the library is used: no animated component, no hook (an animated component would
   write a style attribute on the server). */
export { Controller } from '@react-spring/web';
