/* Every move of the app runs on one engine: react-spring (./engine.ts), driven from code. A move is a spring that
   drives a few numbers of one element and writes them on it through the CSSOM (el.style), after mount: nothing that
   moves is written in markup, so a prerendered page carries no style attribute and hydrates as it was drawn.

   - One move per element and slot ('pose', 'fly', 'turn'...). A new move in a slot takes over from where the element
     is, at the speed it has: its values and their velocity carry over, nothing jumps or starts again from zero.
   - The first frame of a move is written at once, in the task of the change it answers: the frame painted next shows
     the element where it leaves from, never first where it goes.
   - Every move comes to rest within 500 ms (spring.test.ts), and is quiet under prefers-reduced-motion: nothing is
     written, the element stays where it is laid out.
   - The engine is a chunk of its own, loaded once the page has loaded (warm(), from the frame). A move asked for
     before it is in holds its first frame and starts when it lands; if it cannot load, the move ends where it rests.

   The registry of the moves (`slots`, the moves waiting for the engine, the engine once loaded) is the one
   module-level state of the motion engine.

   Import from 'app/spring', the stable path: spring/feel.ts holds the feels, spring/run.ts the moves and their
   registry, spring/pose.ts the poses (arrive, hold, wipe). */
export { DEAL, FADE, type Feel, MOVE, POINT, ROLL, SWAP, settles, TURN, type Vals } from './spring/feel';
export { type ArriveOptions, arrive, hold, type Pose, wipe } from './spring/pose';
export { type Run, release, type Spec, spring, type Was, warm } from './spring/run';
