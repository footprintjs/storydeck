# Footprint StoryDeck

For developers publishing technical explanations, product walkthroughs and teaching material.

[Quick start](#quick-start) · [Folder-based deck CLI](#a-deck-from-a-folder-storydeck) · [Live demo](https://footprintjs.github.io/storydeck/) · [API](#api)

**One source, many lenses.** Write a piece of content once, render it three ways:

- **Read** — a detailed, SEO-first article (figure + prose per section).
- **Scroll** — scrollytelling: a pinned figure "stage" that advances as the narrative scrolls.
- **Watch** — an animated, click-through slide deck.

Same content, your lens. It's the footprintjs idea — *one canonical record, you choose the view* —
applied to content. A React library; theme-agnostic; ships compiled ESM that Node and any bundler load as-is.

> Demo (dogfooded — storydeck explaining storydeck): **[footprintjs.github.io/storydeck](https://footprintjs.github.io/storydeck/)**
> First consumer: the **[footprintjs blog](https://footprintjs.github.io/blog/)**.

## The model

The unit is a **Section** that owns **1..N slide steps** plus authored prose:

```
Section = { key, label, heading, steps: [slideHtml, …], body }   // body = rendered HTML
Post    = { …meta, sections: [Section, …], deckSteps: [slideHtml, …] }
```

- **Read** shows each section's *final* step as one figure + the prose.
- **Scroll** pins the figure and advances through the steps on scroll.
- **Watch** plays `deckSteps` (every slide) in a deck.

A section with several steps is a **group** — a progressive build collapses to one figure in Read,
plays in full in Watch/Scroll. One data model, three behaviours.

### A live figure, in Scroll

A section may carry a **`figure(beat)`** render function beside its `steps`. When it does, Scroll's
pinned stage renders `figure(beat)` instead of the slide canvas:

```jsx
const sections = assemblePost({ meta, sections: meta.sections, bodyMd, deckSlides }).sections
  .map((s) => ({ ...s, figure: (beat) => <MyChart beat={beat} /> }));

<ScrollyView sections={sections} />
```

Three things are true of it, and each is a decision:

- **It is hosted outside the scaled canvas.** `SlideFigure` fits a fixed 1920×1080 box to the column
  with a CSS transform; a live chart under a transform hit-tests in the transformed space while it
  measures in its own, so a brush lands in the wrong place. The live figure gets a plain block.
- **It is mounted once for the whole scroll.** The stage renders it without a key, so moving a beat
  re-renders the same subtree rather than tearing it down — a live figure is usually bound to
  something that persists, and remounting it every beat would throw that away and flash. The HTML
  path keeps its per-beat key: a new string is a new figure and has nothing to preserve.
- **Read and Watch are untouched.** A live figure cannot be joined as markup — `SlideDeck`
  concatenates every step into one canvas and `BlogView` shows the last — so those lenses go on
  showing the slide HTML, which is the snapshot of the same beat. One data model, one additive
  field, two lenses that never learn about it.

A function cannot come from JSON, so `figure` is not part of the authoring model: `assemblePost`
builds sections from post.json + Markdown, and the consumer attaches `figure` to them. The beat a
figure is handed carries `sectionKey`, `step` and `index` — which beat it is being asked to draw.

### A figure in any framework: `StoryFigure`

A section's `figure` may instead be a **`StoryFigure`** — three plain methods, no React:

```ts
interface StoryFigure {
  mount(el: HTMLElement): void;                         // draw into this element
  seek(beat: StoryFigureBeat): Promise<string | void>;  // the reader is on this beat: move there
  dispose(): void;                                      // take down what mount drew
}
// StoryFigureBeat = { key, index, sectionKey, step } — plain data
```

```js
const figure = { mount(el) { chart.attach(el); }, seek: (beat) => chart.goTo(beat.sectionKey), dispose() { chart.detach(); } };
<ScrollyView sections={sections.map((s) => ({ ...s, figure }))} />
```

It is the seam for a figure the story should not have to know: a chart library, a canvas, another
framework's component. `ScrollyView` adapts it in a thin host — mounted once while it is on stage (a
different section's figure is disposed and the new one mounted), and asked to `seek` on every beat change.
**A seek that cannot move says why:** it resolves to a sentence, and the lens prints that sentence under the
figure, verbatim, until a later seek answers; it resolves nothing when it moved. Only the latest seek's
answer is shown, and a seek that rejects is shown as the lens's own sentence. The lens judges nothing — the
figure knows whether it can stand on a beat. `isStoryFigure(value)` is the check the lens uses.

## Focus: what a click is about, and what happens to the rest

A talk often tells its story on **one picture** — a diagram, a page, a timeline — click by click. Each
click is *about* something, and the audience must see what, without losing where they are. That is a
decision every click makes again, so it is data on the click, and the library does the rest:

- the click names its **subject** (the pieces it lights); everything else shown is the **context**;
- it picks a **strategy** for showing the two — one of each kind at most:

| Kind | Strategies | What happens |
|---|---|---|
| look | `grey` (default) · `hide` · `keep` | how the context looks: greyed in place, hidden, or left as it is |
| camera | `zoom` | the view closes in on the subject — where the click's mover leaves it (`share` 0.7 of the area, above 0 and 1 at most; `most` 2.5×, from 1 to 100 — refused otherwise, as fit's are): so a click can close in while its parts fly apart (`zoom apart`) or move (`zoom place`). With `left`/`right`/`up`/`down`, which keep the context in view beside the subject, it is refused |
| camera | `fit` | the view frames everything shown, lit and greyed, where the click's mover leaves it: it slides to a piece that comes in and pulls back as the picture grows (`share` 0.8 of the area, never closer than `most` 2.5, never further than `least` 0.25). Under `hide` only what is lit is shown, so only that is framed. It keeps the context in view, so it goes with every mover |
| camera | `pan` | the view moves to the subject and keeps its size: the scale the last click left it at. Choose the size once with `zoom` or `fit`, then pan: a run of clicks that each `zoom` on their own subject pumps the view in and out |
| mover | `left` · `right` · `up` · `down` | the context steps aside that way, smaller (`scale`), and the subject grows into the room it leaves (`grow`, `fill`, `gap`, `align`; `move: 'aside'` keeps the subject where it is) |
| mover | `place` | named groups moved by the amounts you give (`groups: 'page floor: -90 -200 0.5 \| tl: 0 -230 1.1 @ 960 968'`): a layout you art-direct, still animated from wherever the last click left it |
| mover | `apart` | the exploded view: named groups fly apart along the vectors you give (`apart: 'lid: 0 -120 \| core: 160 0 \| base: 0 120 1.1'`), one spring each, `stagger` ms apart (35), and come back together on a later click without it — the last one out is the first one back |
| overlay | `blur` | everything outside the subject's frame is blurred; a frame (and a `label`) on it, or on the `rect`s you give |
| order | `path` | the subject comes on piece after piece along a route, as a request travels it — node, wire, node: each lit piece on it lights at its turn (`step` seconds apart, 0.35) and glows as it is reached; `route` names the order (default — and for an empty `route` — the click's `on`, or its `in`); a greyed piece on it takes no turn, and a route with no order at all (`on: ['*']`) is refused; a `line` ("agent → MCP → gateway") names the route, shown as the last turn starts. A deck's own `filter` on a path piece is not carried through the glow: it steps where the glow starts and ends |

`'left blur'` reads: the context steps aside to the left, greyed, under a blur, and the subject grows on
the right, framed. `'path grey'` lights a route in turn and greys the rest. Bring your own strategy of any kind
(`strategies: { name: { kind, … } }`); what your own order's `route()` gives is checked like the built-in's — piece
names, a `step` of 0–5 s, a text `line`, a `lineAt` of `'x y'` — and refused with the fix when it is not.

**I want this, write that.** The questions a deck author asks most, and where the answer is:

| I want | Write |
|---|---|
| the view to close in on what the click is about | `data-focus="zoom"` |
| the whole picture kept in view as it grows | `data-focus="fit"` |
| the view to move on without changing size | `data-focus="pan"` |
| a panel or a legend that stays put while the view moves | `data-stage="panel"` on its pieces |
| a floor or a backdrop the view should not frame | `data-ground` on it |
| a block's long name broken with the first line full ("Logs to S3 / Archive"), not the two lines alike | `data-break="fill"` on the block (`"even"` is the usual) |
| blocks on a floor without working out where each goes | `data-iso="block"` with no `data-at` on any block, and a wire for each thing joined: the build places them |
| pieces to come one after another | `data-focus="path"`, in the order of `data-on` or `data-focus-route` |
| some to come together, or a turn to take longer | `data-focus-route="a (b c) w1:1.2"` |
| the pieces to wait until the view has arrived | `camera` first in the route |
| my own animation to wait for the view | `animation-delay: var(--sd-arrive-at)` |
| a wire between two pieces, with a dot riding it | `<i class="wire pkt" data-arrow="a to b"></i>` |
| the old piece gone before the new one comes | `data-leave-time` and `data-arrive-delay` on the part |
| a part to arrive with a fade, a push, a wipe | `data-enter="fade"` on its `<section>` |
| words pinned to a piece | `data-callout="server above"` |
| a rule for one piece whose `data-k` has several names | CSS `[data-k~="name"]` (one word of several), not `[data-k="name"]` |

**Stages: what stays put while the view moves.** A panel beside a map, a legend, a small overview in a corner: each
must keep its place while the map's view moves. `data-stage="name"` on a piece puts it on a stage of its own. Every
stage has its own view, and a click's camera moves one of them: the main stage, or the one it names.

```html
<!-- map.html -->
<div data-k="server" class="box" style="…">Server</div>                           <!-- the main stage, as always -->
<div data-k="layers" data-stage="panel" class="chip" style="…">Layer 2</div>      <!-- a stage of its own -->

<!-- clicks.html -->
<step data-in="dns" data-focus="fit"></step>                                        <!-- the map's view moves; the panel stays -->
<step data-on="layers" data-focus="zoom" data-focus-stage="panel"></step>          <!-- the panel's view moves; the map stays -->
```

A stage no camera ever names simply stays put. One stage moves on a click, and every other keeps the view the last
click left it; the main stage alone goes back to the whole map on a click with no camera, as it always did. A camera
sees the pieces of its stage only, so `fit` on the map does not pull back to take the panel in. A wire or a callout
that names no stage stands on the stage of the pieces it touches, when they share one; `check` warns when it joins two
stages (`across-stages`), since it would be left behind when one moves. Each stage's pieces are drawn together, in
the order the map first names the stages, so a later stage is drawn over an earlier one. A piece on a stage is still
a piece: it greys when a click is about something else, so name it in `data-on` to keep it lit. On a map with stages
a piece may not be inside another, and a stage is named on an element of the page, not on a part of an `<svg>` drawing
(put it on the `<svg>`): a stage's piece is cut out whole and drawn in its stage, and both are refused with the fix.

Why stages and not a "pinned" mark: a deck that could not say "this stays put" built a camera of its own out of a
mover, and lost what a camera gives (pieces that come and go with the view, a turn on a route). A piece that stays put
is the plain case of a stage that has its own view; the same rule gives an overview that stays whole, and two pictures
side by side that each close in on their own subject. A map with no stage of its own builds byte for byte as before.

**Waiting for the view.** `--sd-arrive-at` is when the view of this click has arrived: 0 when no view moves and on an
arrival that plays nothing (a jump, a step back, reduced motion), the view's move time when one moves, and the end of
its turn when a route gives it one. A deck's own animation waits on it: `animation-delay: var(--sd-arrive-at)`.

**A picture larger than the slide.** A system drawn at a readable size is often wider than one slide. `zoom` closes in
on what a click is about and never goes further out than the picture as drawn; `fit` shows all of it so far, so the
audience keeps the whole while it grows:

```html
<step data-in="laptop" data-focus="fit"></step>                <!-- one piece: the view is close -->
<step data-in="w1 dns" data-focus="fit"></step>                <!-- the view slides to take the dns in -->
<step data-in="w2 server w3 db" data-focus="fit"></step>       <!-- and pulls back for the rest -->
```

Why a camera of its own: a subject named wider would still stop at 1×, and a picture four slides wide needs the view
further out than that. The move is the same one a zoom makes, so a jump, a step back and reduced motion land at once.

**A path, on a diagram of an app.** An architecture slide is a route more often than a picture: who calls whom.
Write the click's `on` in the order a request travels it, wires included, and the path lights it that way:

```html
<step data-on="agent link-mcp mcp link-gw gw" data-focus="path" data-focus-line="agent → MCP → gateway"></step>
```

Everything on a path keeps its turn: a piece lit from grey glides into colour and the glow in one animation (two
on one `filter` would flash), its ring (`hot`) comes .3 s after its turn, and a dashed twin stays until its solid
twin's turn and only then steps aside, so the wire is never missing. Under a new blur the whole path, line included,
waits .4 s for it, as what a click adds does.

**An order you write inside a click.** "The view moves, then the request leaves, then two things answer together" is
one click, and its order is written once, in the route (`data-focus-route`), as turns:

```html
<step data-in="w1 dns w2 server" data-focus="fit path"
      data-focus-route="camera w1:1.2 dns (w2 server)"></step>
```

| You write | It means |
|---|---|
| `a b c` | one after another, `step` seconds apart (0.35): a route as it always was |
| `(w2 server)` | together, in one turn |
| `w1:1.2` | this turn takes 1.2 s before the next starts; a wire's packet rides that long |
| `camera` | the view's move takes this turn. It takes 1 s, or what you write (`camera:0.6`), and that is the move's time |

So the click above plays: the view slides to take the new pieces in (1 s); then `w1` comes on and its packet rides for
1.2 s; then the dns lights; then `w2` and the server together. Without `camera` in the route the view moves at once,
with the first turn, as before. On a click where the view stays, its turn takes none. A piece really called `camera`
is itself, as a piece called `gw+` is. `review` reads the route back as it plays: `route: the view (1 s) → w1 (1.2 s)
→ dns → w2 + server`.

Why written in the route and not as more options: an order is one thing, and written once it reads the way it plays.
The same written form is read by `footprint-story/motion` (`readTurns`), so a film says an order the same way. A route
that cannot be read is refused while the deck builds, with what to write. A route of names alone is read exactly as
it was before turns, whatever the names and however many; one that uses a bracket or a colon is held to the written
form's bounds (256 turns, a name of 128 characters, no character nobody can see). `camera` is written once: the view
moves once on a click. Not yet a turn: a mover's glide and a blur (the blur still comes first), and a click does not
start by itself after the one before.

**An exploded view, on a figure of parts.** A figure built of parts — an engine, a stack, a page and the layers
under it — explains itself best when the parts come apart: the audience sees what it is made of, then sees it whole
again. Name the parts as groups and the way each one leaves:

```html
<step data-focus="apart" data-focus-apart="lid: 0 -120 | core: 160 0 | base: 0 120 1.1"></step>
<step data-on="core"></step>   <!-- no apart: the parts come back together, the core lit -->
```

Each group has one spring, its value 0 together and 1 apart, a little under critical damping, so a part settles with
a hint of weight instead of stopping dead. The groups set off `stagger` ms apart (`data-focus-stagger`, 35) — out in
the order written, back in reverse — so the last one out is the first one back. A click that turns the parts round
mid-way reschedules only the groups not yet at its target (those turning round, and those still waiting to set off),
in order, each a stagger after the one before and never sooner than a start it was already waiting for — so the
order is kept: among them the earlier groups always lead, and a click that keeps a group's target keeps its time.
The order is what the library keeps; where the parts go is yours — vectors that cross make paths that cross, so give
each part its own way out. The click after a close keeps the closing groups on their springs one click more, so a
quick click lets them settle from wherever they are. A line or connector that carries a group's name
(`data-k="wire core"`) moves with that group, keeping its place against it. `apart` is a mover, so it goes with a look (the rest
greyed), a camera (`zoom apart`: the view closes in on the subject where it flies to), an overlay and an order, and a
click that also asks for `place` is refused, naming the fix; across clicks the two compose: the parts fly out from the
layout `place` left, and back into it.

The springs run in `focusRuntime` (the Watch lens, `SlideDeck`, installs it; a built page inlines it), each deck on
the page its own, played as Web Animations of the same `translate`/`scale` every mover uses (so a piece's own
transform, an SVG group's `transform` attribute included, is never overwritten), which means the video renderer
steps them like any animation. Nothing of a spring is written on the piece: at rest the animation is over and the
piece is exactly as drawn — closed, the figure is its static art. A jump, a step back, print and reduced motion land
at once, as every focus does.

The plan is plain data (each piece's state, what changed since the last click, how far it moved), so a
renderer only draws it. `footprint-storydeck/focus-html` writes it into slide HTML at build time and
`footprint-storydeck/focus.css` animates **only what changed, only on a forward click** — a jump or a step back
lands at once (inline `focusRuntime` in the page), and print shows every click as it lands.

```js
import { planFocus } from 'footprint-storydeck/focus';
import { readPieces, drawFocus, wrapStage, slideClass, focusOverlay, focusRuntime } from 'footprint-storydeck/focus-html';

// Every element with data-k="name …" and an inline left/top (width/height) is a piece.
const { html, pieces } = readPieces(`
  <div data-k="page" style="left:120px;top:370px;width:700px;height:460px">…</div>
  <div data-k="code" style="left:930px;top:260px;width:500px;height:250px">…</div>`);

const area = [0, 230, 1920, 1000];   // below the headline, above the footer
const { looks } = planFocus([
  { in: ['page', 'code'] },                                        // both come in, lit
  { on: ['code'], focus: 'left blur', options: { label: 'the click' } },
  { on: ['code'] },                                                // the page glides back, greyed
], { pieces, area });

// The stage (a zoom) goes inside the map's own box; the blur, in slide pixels, outside it.
const slides = looks.map(look => `<section class="${slideClass(look)}">`
  + `<div class="map">${wrapStage(drawFocus(html, look), look)}</div>${focusOverlay(look, { area })}</section>`);
// …and once in the page (inline it in a built page: `(${focusRuntime})()`), so only a forward click animates.
```

Pieces don't nest, so each one greys and moves on its own; a mover keeps every group's shape (the
pieces of the subject move together, around the subject's centre) and composes with a piece's own
transform (it uses CSS `translate`/`scale`, not `transform`). A mover's `aside` and `subject` options (or, on a
click with no mover, the camera's) name its two groups when they are not simply the greyed and the lit pieces, and `data-twin="name"` makes
a piece (a dashed wire under a solid one) step aside while its twin is lit. A piece that leaves fades out
from how it looked and where it stood; a blur that moves to another subject stays, and only its frame is
new; overlapping holes stay clear, and nothing outside the `area` is blurred.

## Tour: a deck that shows its point while nobody is using it

A deck left on a screen with nobody presenting it — at a booth, on a post's Watch lens, as a page's hero figure — is
mostly looked at by people who have not touched it yet. If it sits on its first slide, they never see what it is
for. So, left alone for a moment (1.4 s), it plays a short loop of **stops**, the clicks that make its point, and the
moment someone reaches for it, it hands itself over:

- it drives the **same targets a person would** — the deck's own `goTo`, so a stop one click on animates as that click
  does (focus, `apart`'s springs and all) and a jump lands, as a person's jump does; there is no second animation to
  keep in step;
- **accessibility first**: the moment someone uses it — a key, a tap, a click, a focus, a real move of the pointer
  over it (looked at every 250 ms, so a resting mouse or the deck moving under it is no move, and a finger lifting off
  is not someone leaving), or a move it did not make (the presenter window) — it hands itself over, and it does not
  take the deck back soon: only after **45 s of quiet** (`resumeMs`), or once the deck has left sight and come back.
  It then goes on from the stop they left it on, when that is a stop;
- **Escape**, or the small **"Stop tour"** control it shows while a tour can move in view (or the page's own element
  marked `data-tour-stop`, which it uses instead), stops every tour for the rest of the page view (WCAG 2.2.2). Escape
  is one key with three meanings on a StoryDeck page, each by what is running: while listen mode plays, it stops listen
  mode, and only that; in `PostView`'s Watch lens it returns to Read; and wherever a tour runs it stops every tour on
  the page — so in a touring Watch lens one Escape does both;
- it **waits while out of sight** — scrolled away (IntersectionObserver, reading the newest entry) or the page
  hidden — and while listen mode plays the deck (the deck carries `data-listening`); under **reduced motion** there
  is no tour.

The plan is plain data — the stops, each one's hold, the waits — that a person or an LLM can read, and that the
deck's notes can say in one line (`tourText`):

```js
import { idleTour, tourPlan, tourText } from 'footprint-storydeck/tour';

idleTour(document.querySelector('deck-stage'), { stops: '3 4 5 9:6s', hold: '3s' });   // clicks as the deck counts them
tourText({ stops: '3 4 5 9:6s' });
// "Left alone for 1.4 s, it tours itself: slide 3 for 3 s, then slide 4 for 3 s, then slide 5 for 3 s, then slide 9
//  for 6 s, and round again. A key, tap, click or move hands it over until 45 s of quiet; Escape or "Stop tour" stops it."
```

Declared on the deck instead, for a page built as HTML: `<deck-stage data-tour="3 4 5 9:6s" data-tour-hold="3s">` (and
`data-tour-idle`, `data-tour-resume`), with `(${idleTour})()` once in the page; a deck whose `data-tour` it cannot
read is left out with a console warning naming the fix, and the others still tour. A stop is held 300 ms or more. In
React, the Watch lens takes the same spec — `<SlideDeck steps={…} tour="3 4 5 9:6s" />` — and `PostView` passes the
post's own `tour` (post.json), so a post opts in where its structure is written. A figure that is not a deck tours
through its own function: stops are its names, `go` is what a person's click calls
(`idleTour(figure, { stops: ['lid', 'core'], go: (part) => show(part) })`). The tour's state rides on the element as `data-tour-state` (`waiting`,
`touring`, `paused`, `hidden`, `still`, `done`), so a page can say "touring — touch to explore"; the control is
`.sd-tour-stop`, styled as weakly as can be, so a page restyles it.

It lives on the Watch deck, not in the Scroll or Read lenses: their figure follows the reader's scroll position, so a
tour there would move the page under the reader's eyes; a deck is a place a person steps through, and the tour steps
through it the same way.

## Narration: the deck tells itself, in your voice

A talk lives on after the room: someone opens the deck alone, or it becomes a video. The words were in the
speaker notes all along, so narration is data on each click, and the library turns it into speech, captions and
timing — the same words, three uses. The rules underneath — what a voice says for a number or a symbol, the clip
cache, the captions and YouTube's chapter rule — are [footprint-story](https://github.com/footprintjs/footprint-story)'s,
shared with footprint-storyreel; StoryDeck adds what is the deck's own:

- **what the voice says** — `narrationText(notes)`: the notes as a voice reads them. An acronym stays as written
  (a cloned voice says LLM, HCI, MCP as quick letters; spaced out, "L L M" came out slow and odd), only the words
  a voice misreads as a word are spelled (`SPELL`: UI, API — pass your own `spell`, which also gives a word in
  another script its reading), numbers become words, a lone symbol that means something is said (`SAY`: & + = < > ×
  % and Greek letters), any other word without a letter is a pause that keeps its sentence end (a forced aligner
  needs letters in every word), and a line after `[draft]` (a bridge you wrote for the deck) is said, and shown apart;
- **a clip per click, cached by what it says** — `footprint-story/voice` (Node). A clip's key is a hash of the
  voice settings and the exact words, so editing one note re-voices that click and nothing else, and an interrupted
  run keeps every batch it finished. The voice is a port (`{ name, synthesize(scenes, { work }) }`); `chatterboxKit`
  is one adapter — a local voice kit (Chatterbox, words aligned with MMS_FA; nothing is uploaded). `footprint-storydeck/voice`
  carries the clips inside one page (`embedClips`);
- **in the page** — `footprint-storydeck/narration-html`: N shows this click's notes, P opens a presenter window that
  stays in step, and L plays the deck by itself — each click in your voice (the clips carried in the page), or
  the browser's where a click has none — captions lighting sentence by sentence (styles: `footprint-storydeck/narration.css`).

```js
import { voiceClips, chatterboxKit } from 'footprint-story/voice';
import { narrationText } from 'footprint-storydeck/narration';
import { embedClips } from 'footprint-storydeck/voice';
import { notesData, notesRuntime, listenRuntime } from 'footprint-storydeck/narration-html';

const texts = clicks.map(c => narrationText(c.notes.now));   // one per click; '' where a click says nothing
await voiceClips(texts, { cache: 'voice/cache', profile, engine: chatterboxKit({ kit: '../voice-kit' }) });
const voice = embedClips(texts, { cache: 'voice/cache', profile });   // { tags, have, wanted }: "voiced 198 of 198"
page += notesData(clicks.map(c => c.notes)) + voice.tags
  + `<script>(${notesRuntime})();(${listenRuntime})();</script>`;
```

Or leave the script to the command, which does all of that for a deck folder:

```mermaid
flowchart LR
  said[What each click says] --> named{A voice named?}
  named -- no --> read[Read the clips and say what is left]
  named -- yes --> voice[Voice what is missing and keep each clip]
  voice --> read
  read --> build["storydeck build --voice carries the clips you have"]
```

```bash
storydeck narrate my-talk                                     # what each click says, voiced or not; asking costs nothing
storydeck narrate my-talk --kit ../voice-kit                  # voices what is missing, and keeps every clip it finishes
storydeck narrate my-talk --kit ../voice-kit --takes takes    # your own recordings, lined up by the kit's aligner
storydeck narrate my-talk --kit ../voice-kit --only 1-3,7     # a few clicks first, to hear them
storydeck build my-talk --voice                               # the page carries the clips
```

The clips stay in `my-talk/voice/cache`, found by their words and the voice's settings, so changing one note re-voices one
click. A deck names no voice: a voice kit runs Python on your machine, so only your command, or the MCP server's start,
says where it is.

A cloned voice is the speaker's own: keep a page that carries the clips internal, and build the public one
without them (the listen mode falls back to the browser's voice).

## Video: the deck as a narrated video

`footprint-storydeck/video` (Node, with ffmpeg 5.0 or newer) renders a deck with its clips into a video for YouTube: every click on
screen while its clip plays. Each click is made forward, so its entrance plays as in the room; then every
animation on the page is paused and **stepped frame by frame** — the same deck renders the same frames — until
the last entrance ends, and that frame is held for the rest of the clip. Beside the video come what an upload
asks for: `captions.srt` / `.vtt` (by sentence, timed by the clips' aligned starts, the words as written),
`chapters.txt` (the chapters YouTube will show, by its rule — the first at 0:00, three or more, 10 s each: a chapter
too short is merged into the one before, and `chapters.changes` says what moved), a `thumbnail.jpg` and a
`timeline.json`. The frames and sounds are made in a temporary folder and removed (name a `work` folder to keep
them); `out` gets the finished files only. Each picture is read at the video's frame rate — an image's own 1/25 s
would drop one entrance frame in six at 30 fps, and a test with the real ffmpeg holds that line.

```js
import { chromium } from 'playwright-core';
import { renderVideo, deckStageDriver } from 'footprint-storydeck/video';
import { clipFor } from 'footprint-story/voice';
import { narrationText, writtenText } from 'footprint-storydeck/narration';

const steps = clicks.map(c => {
  const spoken = narrationText(c.notes.now);
  return { label: c.label, written: writtenText(c.notes.now), spoken, clip: clipFor(spoken, { cache: 'voice/cache', profile }) };
});
await renderVideo({
  url: 'file:///…/deck.html', steps, out: 'out/video', name: 'my-talk',
  driver: deckStageDriver({ chromium }),            // the browser is a port; this drives storydeck's <deck-stage>
  chapters: c => (/^Part \d+ · /.test(c.label) && !/ · \d+$/.test(c.label) ? c.label : null),
  thumbnail: c => c.label === 'Title',
  only: [1, 14],                                    // a test strip first: a minute, not half an hour
});
```

## PowerPoint: the deck as a .pptx

Conferences often ask for the talk as a PowerPoint file. `footprint-storydeck/pptx` (Node, no ffmpeg) exports one
through the same browser port as the video, so a deck that can be filmed can be exported:

- **one slide per click** — the click's settled picture (made forward, its entrance played to the end, as the
  video's held frame) full-bleed on a 16:9 slide; its written notes as the speaker notes, a paragraph per note;
  its headline (or label) as the slide's title, in the title placeholder just above the page, so the outline, the
  slide list and a screen reader read it and the audience does not see it; a fade between slides;
- **a narrated deck that runs by itself** — with clips (as the video takes them, or found in the voice cache), each
  slide carries its clip, which plays as the slide starts, and moves on after the clip plus `gap` (a click without
  a clip after `noclip` plus `gap`, the video's timing). Without clips no slide moves on by itself: the speaker clicks.

**What it is, honestly:** pictures plus notes plus sound. A slide's words and shapes are in its picture, not
native PowerPoint text or shapes, so they cannot be edited there. Turning a deck's HTML into native shapes is a
possible later step.

**Why a flowchart.** The export is a [footprintjs](https://github.com/footprintjs/footPrint) flowchart —
PlanClicks → GatherClips → CheckClips → TimeTheDeck → ShootPictures → CheckPictures → WriteParts → Zip →
CheckPackage → Verdict → Deliver — so every run leaves a record that explains it, to a person or an LLM
(`done.narrative`). Each check is a `decide()` that records its evidence: a clip whose file is gone, one PowerPoint
cannot play (not a .wav, .m4a or .mp3; an empty file; or bytes that do not begin as their kind of file — RIFF…WAVE,
ID3 or an MP3 frame, ftyp), one over `maxClip` (300 s), a click that says words with no clip;
a click without a 16:9 PNG; a package that does not read back as planned. A refusal names each click and its fix,
carries the record (`error.narrative`), and writes nothing to `out`. The clips are checked before a browser opens.
footprintjs comes with StoryDeck (since 0.16.0, when `check` and `build` became a flowchart too). It is loaded only
when an export or a run starts; the deck's browser runtime never loads it.

```js
import { chromium } from 'playwright-core';
import { deckStageDriver } from 'footprint-storydeck/video';
import { exportPptx } from 'footprint-storydeck/pptx';

const done = await exportPptx({
  url: 'file:///…/deck.html', steps, out: 'out/my-talk.pptx',   // the steps the video takes; or `out` a folder → <name>.pptx
  driver: deckStageDriver({ chromium }),
});
// done: { file, slides, voiced, runtime (s the deck runs by itself, or null), bytes, clicks, narrative }
// [Condition]: No rules matched, fell back to default "Every clip is there, playable and within maxClip": TimeTheDeck.
// …or, refused: exportPptx: a clip is not ready: click 12: its clip lasts 412 s, over maxClip (300 s) — split its notes across clicks, or raise maxClip

// From the deck's clicks and the voice cache instead of steps (give `voice` the `spell`/`say` the clips were voiced with):
await exportPptx({ url, deck: clicks.map(c => ({ label: c.label, notes: c.notes })), voice: { cache: 'voice/cache', profile }, out: 'out', driver });
```

The file is written by hand, with no dependency: a small ZIP writer (`zlib`'s raw deflate and a CRC-32) and a
minimal PresentationML part set (ECMA-376) — content types, relationships, the presentation, one master and one
title-only layout, a theme for each master, the slides, a notes master and a notes page per slide, the media (a
sound said on two clicks is stored once, matched by its bytes) and the document properties. The pieces are
exported for pictures made elsewhere: `pptxParts({ slides })` gives the parts, `zip(parts)` the file, and
`checkPptx(bytes)` reads one back — the ZIP against its CRC-32s, every part well-formed and typed, every
relationship's target there, every `r:id` known, slide, master and layout ids in PowerPoint's ranges, shape ids
unique on each slide — and lists each slide's title, notes, pictures, sound and time. Each export runs that check
before it writes to `out`. The tests also run Info-ZIP's `unzip -t`; LibreOffice, where it is installed, opens
the file and prints it to PDF; and with `STORYDECK_OOXML_SCHEMAS` pointing at the ISO/IEC 29500 schemas, every part
is validated against them. Limits: a clip is embedded as it is (a .wav as voiced: about 3 MB a minute at 24 kHz
mono — convert to .m4a to shrink a long talk); no ZIP64, so a file stays under 4 GB; the slides advance by
themselves when the show's "use timings" is on (PowerPoint's default).

## A deck from a folder: `storydeck`

Building a talk by hand meant writing a build script for it: reading the maps, planning each click's focus,
wrapping the slides, inlining every runtime. That script was the same for every deck, and it was where an editing
session spent its time. So a deck is now a **folder**, and the library builds it:

```
my-talk/
  deck.json      { "title": "A request, end to end" }   — and footer, look, area, checks when you need them
  clicks.html    a <section> per part; on a map, a <step> per click (data-in, data-on, data-focus, <h2>, notes)
  map.html       the picture: every data-k element with an inline left/top/width/height is a piece
  theme.css      a few tokens to make it yours (light, :root.dark); any rule you write wins over the base look
  icons/*.svg    drawn identities, used as <i class="ic" data-icon="server"></i>
```

```bash
npx footprint-storydeck init my-talk      # a starter deck that builds and checks clean
npx footprint-storydeck dev my-talk       # live preview: a save rebuilds, reloads on the same click, plays it again
npx footprint-storydeck feedback my-talk  # the notes left in the dev page, for whoever edits next
npx footprint-storydeck build my-talk     # checks, then my-talk/index.html — one page, every runtime inside, no network request
npx footprint-storydeck log my-talk       # the last checks and builds: verdicts, rounds of fixing, tool calls
npx footprint-storydeck log my-talk --run 1 --why verdict   # where a value of that run came from, from its record
npx footprint-storydeck log my-talk --run 1 --why at --map map   # why an isometric map is so (where its blocks stand), from that map's own record
```

`build` is the one call after an edit. It reads the deck once, checks it, writes the page, and answers in one order:
the verdict first (`clean`, `fix <n>` or `broken`), then each thing to fix with its click and its fix, then what was
written, then what changed since the run before.

```text
fix 2 — 0 errors, 2 warnings
warn  click 4 "server" · words: the headline is 14 words (at most 12) — keep the canvas short and move the rest into the notes
warn  click 9 "cache" · spills: text spills out of "cache" by 12 px wide ("Cache") — shorten it, or give the box more room
✓ index.html · 57 clicks · 412 KB · 38 ms
since the last run: 3 fixed, 0 new · round 2
```

What a browser found stays open until a browser measures again: a build without `--layout` after one that found a
spill begins `clean so far — 1 problem a browser found before was not measured again (--layout measures)`.

`check` is the same run with nothing written (`--strict` fails on a warning too; `--layout` also measures the page in
a browser). Both are one [footprintjs](https://github.com/footprintjs/footPrint) flowchart, so every run leaves a
record of each choice it made, and `storydeck log` reads it back: how many rounds a deck took to come clean, beginning
with how many problems, and one run in full (`--run 1`). The runs are kept with you (`STORYDECK_HOME`, or
`~/.storydeck`), never in the deck. How it is built: [deck/run](https://github.com/footprintjs/storydeck/tree/main/deck/run).

- **One page, in development and in the room.** `dev` serves the very page `build` writes, with a small dev client
  added: a save reloads on the click you were on and plays that click again (*replay on save*), a save that breaks the
  build shows why over the last good page, and a bar names the click you are on. Nothing of it ships. The page keeps the
  keys a talk needs: ← → Space step, **T** light/dark, **N** notes, **P** presenter window, **L** read aloud.
- **Co-editing: the person points, the agent edits.** In the dev page, **note** leaves a note on the click you are on
  (appended to `feedback.md`, a checklist), and **Alt-drag** moves a piece: its new left/top — or a wire's
  coordinates — is written into the map file, every other byte kept, and the page reloads on the same click. An agent
  reads the open notes (`storydeck feedback`, or the MCP `feedback` tool; `check` counts them), makes the change, and
  ticks the line (`- [x]`). Pointing costs the person a second and the agent no screenshot. Each note is signed with a
  key kept with you (`~/.storydeck/key`) for that deck's folder, so a feedback.md that came with someone else's deck is
  never read as your requests: its lines are counted, never listed.
- **How a part's pieces arrive and leave.** `<section data-arrive="fade" data-arrive-time="0.9" data-arrive-delay="0.5"
  data-leave-time="0.5">` sets it for all of the part's clicks, with no CSS of your own: `data-arrive` is `grow` (the
  default) or `fade`, and the others are seconds. A delay shorter than the leave time crossfades; longer, and the old
  piece is gone before the new one comes. `data-enter` is how the slide arrives; this is how the pieces on it do. It keeps the rules of
  every arrival: it plays on a forward step, and a jump, a step back, reduced motion and print land at once. A deck that
  asks for none builds byte for byte as before.
- **A part that differs from the real thing says so.** A picture is believed, so a process run 30 times faster or a
  part drawn far larger than it is reads as how the thing is. `<section data-label="Inside" data-differs-time="30"
  data-differs-scale="The dots are drawn far larger than real" data-differs-said="thirty times faster">` declares it, and the
  deck says it: on the slide by default, a label at the top right of each of the part's slides ("Time shown 30 times
  faster"; `data-differs-shown` gives other words, `A | B` for two labels, or `false` for the notes alone), in the notes with
  `data-differs-said`, the phrase that says it (`A | B` for one per statement), or both. A factor a label can say is 1.01 or
  more, or 0.99 or less, up to a billion times either way. Each statement declared needs a line or a phrase of its own, and
  a number in the time's line must be the one declared. A deck in another language gives its own words: the default ones
  are English. A value is read as a browser reads it: write `&gt;` for a `>` and `&#124;` for a `|` in your words. `check`
  refuses a phrase the part's notes do not hold, matching whole words in order, as a film does. `check --layout` warns when a
  label meets the kicker, the headline or a lit piece. `review` says how each click differs, and a video shows the labels as
  the page does. A deck that shows no label builds byte for byte as if this did not exist. It reads what is declared, and
  cannot see a speed-up nobody declared. A part told as an analogy says that too: `data-differs-analogy="people stand in
  for the services"` shows "An analogy: people stand in for the services", and it counts as a statement of its own.
- **One page to read, scroll or click through.** A deck you send should work however it gets opened, on a phone too, with no
  site behind it. `"lenses": true` in deck.json adds a switch to the built page: **Read** is an article, with each part's
  picture and what is said about it as prose; **Scroll** keeps the picture in place while the words go by, and it changes
  as they do; **Slide** is the deck as it always was. All three come from the deck's own slides, headlines and notes, so
  they cannot drift. The page opens on Slide, and a link ending `#read` or `#scroll` opens that one. In a deck in another
  language, give the words: `"lenses": {"read": "Lire", "scroll": "Défiler", "slide": "Diapos"}`. Clicks with no notes
  have no prose in Read and Scroll, so write the notes. A deck that doesn't ask builds byte for byte as before.
- **A ready-made look to start from.** `"look": "base"` in deck.json, which `init` writes for you, brings the tokens,
  light and dark, and the pieces a picture is made of, so a deck looks finished before anyone writes CSS, and `T` still
  switches light and dark. Make it yours by changing a token in theme.css:

  ```css
  :root { --accent-ink: #7c3aed; --sd-radius: 6px; --sans: Georgia, serif; }   /* reaches light and dark */
  :root.dark { --accent-ink: #c4b5fd; }                                        /* dark's own */
  .box b { color: #be123c; }                                                   /* any rule of yours wins, no !important */
  ```

  | Class | What it is | What goes inside |
  |---|---|---|
  | `box` | one thing in the picture | an icon, `<b>`, `<small>` |
  | `chip` | a small value with a label | `<b>`, `<small>` |
  | `area` | a place the pieces stand in; write it before them in the map, so they sit on top | `<b>` names it |
  | `group` | pieces that belong together | `<b>` is its heading |
  | `card` | an icon with a title and a line beside it; `.cards` lays a row of them on a plain slide | an icon, `<b>`, `<small>` |
  | `title-block`, `points` | a title slide, a list of points | `<h1>` and `<p class="sub">`; `<li>` |

  Add `ok`, `warn` or `bad` to colour a piece's edge and icon, and the heading of an area or a group. On a wire, `req` is a
  request and `ret` a dashed answer. The tokens: `--bg --bg-elev --fg --fg-muted --line --accent-ink --sd-accent --sd-glow
  --sd-dim-opacity --sd-ok --sd-warn --sd-bad --sd-radius --sans --mono`. What a click lights (`--sd-accent`) follows
  `--accent-ink` until you set it; a part with its own `data-theme` and a new accent sets both. The stylesheet is
  `look-base.css`, every rule in `:where()`, and only a deck that asks carries it: one that doesn't builds byte for byte
  as before. Its pieces are drawn only inside a slide, so a site showing a deck in its own page keeps its own `.card`.
- **A part can have its own look.** `<section data-label="3 · Storage" … data-theme="ledger">` puts
  `data-theme="ledger"` on each of that part's slides, so `theme.css` can dress it: redefine the tokens for it
  (`[data-theme="ledger"] { --bg: …; --text: …; }`, and `:root.dark [data-theme="ledger"]` for dark) and give its pieces
  their own style. Tokens inherit, so the chrome, the focus and every piece of that part follow. A theme is one
  lower-case name (letters, digits and dashes); a part without one is drawn as before, byte for byte. The title and the
  closing slide are parts too, so they can have their own look. To have the page around the slide (the letterbox)
  follow the part on screen as well, select the active slide in the same rule:
  `[data-theme="ledger"], :root:has([data-deck-active][data-theme="ledger"]) { … }`. `check` warns about a theme
  that theme.css never selects (a misspelt name changes nothing), and `review` names each click's theme.
- **A part arrives with a change of picture.** `<section … data-enter="push" data-enter-from="right">` plays one of
  the editor's changes StoryReel's films use — cut, fade, dip, wipe, split, iris, push, slide, whip, zoom — with its
  settings as `data-enter-*` (`from`, `line`, `at` "x y" or "centre", `color` — a dip goes through black unless it
  says otherwise — `seconds`, `ease`), as the deck steps into the part; the frame clips both slides while it plays. Only on a forward step: a jump or a step back lands at once, and so does every step under reduced
  motion or with motion off. `review` says how each part arrives.
- **Explore: click a piece, go to the click about it.** `"explore": true` in deck.json lets a viewer wander the
  deck: a click on a piece goes to the click that is about it (the first whose `data-on` names it, else the first that
  takes it in through a `name+`), and "Back to click N" (or Backspace) returns, as a browser's Back does. Pieces that
  lead somewhere show a pointer and a ring on hover, drawn where the piece is: round a box, along a wire's line, round
  the faces of an isometric block. On a touch screen a tap on one explores (tap beside the pieces to
  step), and the keyboard keeps stepping in order. The order you wrote is
  untouched — explore is a way through the same clicks, for a deck left open on a screen or sent to someone.
- **Read first, look last.** A reviewer — a person, or a model that pays for every screenshot — reads the deck as text:
  `outline` (a line per click), `review --click 14` (its headline and words, what it lights, greys, brings in and moves,
  its route, its notes), `check` (what to fix, each with its click and its fix: a headline over 12 words, pieces that
  light just by coming in, a click that changes nothing, a piece never shown, clicks without notes, a theme theme.css
  never styles). `check --layout`
  opens the page in a browser, offline, and finds text that spills out of its box, a label on how a part differs that meets
  what is on its slide, and endless animations that are not loops (it needs Playwright installed beside
  StoryDeck: `npm i -D footprint-storydeck playwright-core`; without it, it says so and the other checks run). `mcp` serves the same tools to an AI assistant:
  `claude mcp add storydeck -- npx footprint-storydeck mcp my-talk`.
- **Words pinned to a piece.** A bubble beside each piece is easy to tie to it, where one card listing everything is not.
  `<div data-k="why" data-callout="server above">Most of the <b>wait</b> is here</div>` puts a bubble beside the server,
  with a tail pointing at it: `above` (the default), `below`, `left` or `right`. It takes its size from its words, stays
  on the slide, and follows its piece when you move the piece. It is a piece like any other, so a click brings it in
  (`data-in="why"`), lights it, greys it and takes it out, and `server+` in a click takes in the server's callouts. It
  unfolds from its tail just after its piece, on a forward step only. An inline `width` or `height` sets its size, and an
  inline `left` and `top` place it by hand, with its tail still reaching the piece. It holds words: `<b>`, `<i>` and `<br>` are fine, and a block like `<p>` is refused.

  It comes in the colours opposite the slide's, dark on light and light on dark, and all of it is yours to change in
  theme.css:

  ```css
  :root { --callout-bg: #fde68a; --callout-fg: #422006; --callout-radius: 4px; --callout-lag: 0s; }   /* the lag: how long after its piece it comes in */
  .callout { font-weight: 500; }        /* any rule of yours wins, no !important */
  .callout-tail { display: none; }      /* or no tail at all */
  ```

  One can have its own colours (`style="--callout-bg: #b91c1c"`), and with `"look": "base"` class `ok`, `warn` or `bad`
  colours it. Its size comes from the default type, so with a larger `--callout-size` give it a `width` or `height` too.
  `check` warns about a callout shown without its piece (`callout-alone`). `check --layout` warns about words that spill, a
  callout that meets another or the headline (`callout-overlap`), and a tail that no longer reaches its piece because
  the piece moved (`tail-miss`). `review` says what each click's callouts say. A callout with a side it does not have, a
  piece that is not there or no words is refused, and a deck with no callouts builds byte for byte as before.
- **Blocks on a floor (the isometric look).** A system drawn as blocks seen from a corner reads at a glance. In
  `map.html`, `data-iso` makes a piece one. Say what is joined to what, and the build places them — no number to type:

  ```html
  <div data-k="floor" data-iso="floor"></div>
  <div data-k="you" data-iso="block"><b>You</b><small>a browser</small></div>
  <div data-k="dns" data-iso="block"><b>DNS</b></div>
  <div data-k="server" data-iso="block" data-size="2 2 1.6"><b>Server</b></div>
  <div data-k="db" data-iso="cylinder"><b>Database</b></div>
  <i data-k="w1" class="wire" data-arrow="you to dns"></i>
  <i data-k="w2" class="wire" data-arrow="you to server"></i>
  <i data-k="w3" class="wire" data-arrow="server to db"></i>
  ```

  A map none of whose blocks has a `data-at` is placed from its wires: on the slide a block stands one step to the
  right of what leads to it, and the blocks led to from one place stand one below the other, far enough apart that no
  block covers another and a wire has room for its arrow. So a system reads left to right and fills the slide. A block
  with no `data-size` is `2 2 1`, a floor with none is fitted round the blocks, and with no `data-iso-grid` the tile is
  the one that lets the blocks fill the slide's area (below the headline, above the footer), from 96 to 160 px: a
  picture too big for that runs past the slide, `storydeck build --layout` names a lit block that does, and a click's
  camera frames what the click shows (`data-focus="fit"`). The same map always gives the same picture. It is all or none: a
  map that places some of its blocks and not the others is refused, naming them. `data-iso-grid="fit"` asks for the
  fitted tile on a map that places its own blocks.

  To place them yourself, each stands where `data-at` says and is as big as `data-size` says, in tiles:

  ```html
  <i data-iso-grid="150 at 1500 150"></i>                                  <!-- optional: a tile's width, and where the floor's far corner stands -->
  <div data-k="floor" data-iso="floor" data-at="-1 -1" data-size="16 9"></div>
  <div data-k="you" data-iso="block" data-at="0 5" data-size="2 2 0.3"><b>You</b><small>a browser</small></div>
  <div data-k="server" data-iso="block" data-at="7 4" data-size="2 2 1.6" style="--iso-color:#bcd6f3"><b>Server</b></div>
  <div data-k="db" data-iso="cylinder" data-at="12 2" data-size="1.8 1.8 1.4"><b>Database</b></div>
  <i data-k="w1" class="wire pkt" data-arrow="you to server"></i>
  ```

  `data-at` is "col row" (col runs down and to the right of the slide, row down and to the left; a third number lifts
  the piece), `data-size` is "wide deep high" for a `block` or a `cylinder` (round: the same width and depth) and
  "cols rows" for a `floor`. Its words stand flat on its top face, and its name (its first `<b>`, inside no other
  element) is made to fit that face: as written when it fits on one line, else broken onto two lines, else smaller,
  down to 16 px. A name that still does not fit is drawn at 16 px and `check` says so (`name-fit`), with the two ways
  out: shorten it, or give the block a bigger top. Where two lines part is a rule you may pick: `data-break="even"`
  (the usual: the two lines as alike as they can be, "Logs to / S3 Archive") or `data-break="fill"` (the first line as
  full as it goes, "Logs to S3 / Archive") — footprint-story's named rules, so the run's record says which one each
  block asked for (`maps made` · `breaks`). Any other value (padding too), one on a block with no plain name, or one
  on a floor is refused. A top is a diamond, as wide across its middle as the block's
  shorter side is long: a block 8 by 1 has room for a short name only, however long it is.
  The fit is counted in letters, since a build has no browser; `build --layout` measures the page itself. Two words
  joined by a no-break space (`&nbsp;`) stay on one line. A `<b>` with a style or markup of its own is left as you
  wrote it. It is a piece like any other: every click, `fit`,
  `zoom`, a route, a wire to it and a callout beside it work as they do on a box.

  **A floor with a name.** A floor names the area it is (an account, a network, a team) with `data-label`, and an
  icon of the deck beside it with `data-icon`:

  ```html
  <div data-k="prod" data-iso="floor" data-size="8 5" data-label="Production account" data-icon="account"></div>
  ```

  The words lie flat on the floor along its front edge (the near edge on the left), a little in from its far end, the
  way a diagram heads a group box; they are part of the floor, so they grey, light and hide with it. Their size
  follows the tile (14 to 28 px), so they are as readable as the floor at any zoom. They are fitted to the edge as a
  block's name is to its top (two lines, then smaller; an icon and capitals take more room), and they move along the
  edge, half a tile at a time, clear of any block or footprint drawn over them and of any cable laid across. `check`
  (`name-fit`) says a label that still does not fit (or whose two lines are deeper than the floor), or one that every
  place along the edge has covered, with the fix. A labelled floor is still ground (a view frames the pieces on it,
  so a close view may leave its words out), unless it names a group.

  **Groups.** Blocks that belong together name their group, and a floor with that group is fitted round them alone:

  ```html
  <div data-k="web" data-iso="block" data-iso-group="frontend"><b>Web</b></div>
  <div data-k="api" data-iso="block" data-iso-group="backend"><b>API</b></div>
  <div data-k="db" data-iso="cylinder" data-iso-group="backend"><b>Database</b></div>
  <div data-k="g-frontend" data-iso="floor" data-iso-group="frontend" data-label="Frontend team"></div>
  <div data-k="g-backend" data-iso="floor" data-iso-group="backend" data-label="Backend team"></div>
  ```

  When the build places the blocks, it places each group's blocks together from the wires inside it, then the groups
  from the wires between them, the same way: the flow reads left to right, group by group, each on its own floor with
  a clear tile between floors, and no number is typed. The fitted picture holds every group's floor, at a tile down to
  64 px; when even that runs past the slide, `check` (`map-fit`) says how far, with the fix (two maps, or fewer
  groups side by side). Placed by hand, a group still fits its floor. A group's labelled floor is not ground: a view
  that frames it holds its words.

  **A map's style.** The look of a whole map is a row of named choices — footprint-story's style columns: `shape`,
  `shading`, `line`, `palette`, `texture`, `effects` — written on an empty `<i>` of its own in `map.html`, the way
  `data-iso-grid` is:

  ```html
  <i data-style="line: ink width 5"></i>     <!-- an outlined look: every face drawn with a 5 px line -->
  <i data-style="line: none"></i>            <!-- no outline round the faces; a floor keeps its tile lines -->
  ```

  Each column is `column: choice`, then each option the choice takes as its name and its value (`width 5`); columns
  are apart with `;` (`line: ink width 4; shading: tones`), and the choices of `effects` with `,`. A column left out
  is today's look, and a map with no `data-style` is drawn byte for byte as before. Why plain words and not JSON:
  every map attribute is written by hand or by a model (`data-at="3 1"`, `data-iso-grid="120 at 960 240 rise 70"`),
  and quotes inside an attribute are the first thing either gets wrong. The choices are footprint-story's
  (`line`: `ink`, with `width` from 0.5 to 20 px, or `none`), so a film draws a map in the same style by the same
  names. A column, a choice or an option it does not have is refused, naming the ones there are; so is a style on a
  piece, a second one, or one on a map with no `data-iso` piece. A map with a style has every stroke value its style
  gives written on its faces as SVG attributes (`stroke-width="5" stroke-linejoin="round" stroke-linecap="butt"`, or
  `stroke="none"`), so the width it names wins over the `--iso-line-width` token; a map with none writes nothing and
  the token still sets its outline. An SVG attribute loses to any CSS rule that names the element, so the colours stay
  the tokens below, a rule of yours on `.iso-top` still wins, and a highlighted floor is still ringed. The run's record says which
  style drew each map (`maps made` · `style`, and `storydeck log --why style --map <map>`).
  A map can be drawn by hand: `<i data-style="line: human:sketchy; texture: human:hatch"></i>` sketches each piece's
  edges (the outline first, then the inner edges, tapered and wobbling) and hatches its sides. These are
  footprint-story's own choices (`footprint-story/human`), which the deck hands its map steps. Each hand-drawn stroke is
  filled as the capped ring footprint-story gives (`strokeOutline`). It is drawn whole and at rest: a page does not play
  a stroke's time; StoryReel does, and the map's record says so (`maps made` · `strokes`). The page holds a map's
  strokes once (a hidden `<svg data-sd-strokes>`), and each click draws them with a `<use>`. So a hatched map costs
  its strokes once, not once a click. `storydeck check` notes a map past 2000 strokes or 2 MB of them, and the build
  refuses one past 20000 strokes or 16 MB (our numbers), naming the fix: a wider hatch spacing.
  A map can name one of footprint-story's **looks**, a style row under a name: `<i data-style="look: line-art"></i>`.
  `outlined` draws a bold contour round each piece over today's tones; `line-art` draws paper faces and ink lines;
  `paper-grain` lays a fine, faint grain over every face; `duotone` prints every line in one ink; `sketchy` is the
  hand-drawn look as one name (white faces, every edge drawn by hand, the sides hatched 28 px apart). A column written
  beside a look replaces that part of it (`look: line-art; texture: human:hatch`). A look that is not one is refused,
  naming the five; so is a look whose every part the row writes itself, since it would draw nothing. On a deck map,
  duotone leaves each face's colour to the page (the theme, `ok` / `warn` / `bad`), as footprint-story does for a map
  with no colours of its own. A page is light or dark when it is viewed (T, the saved choice, else the system), so a
  paper map (line-art, or `shading: paper` in any row) takes the page's own paper (`--bg-elev`) and ink (`--fg`) on a
  dark page, the colours of its lines too (a duotone's ink), and a contour takes the page's ink on any map. Every
  combination of the look columns then keeps names, floor labels and cable labels at 4.5 : 1 or more in both themes.
  Before this, a line-art floor label stood at about 1.1 : 1 on a dark page. PowerPoint and video exports are always
  the light theme: the export browser starts the page with no saved choice and no colour scheme, and a deck has no
  theme chosen at build time. A grain's marks are drawn once a page, like strokes are: a 64-block
  grain map at a 96 px tile went from 246 KB a click to 43 KB. The stroke budget counts their bytes. The run's record
  names the look (`storydeck log --why style --map <map>` · `"look"`).

  **Blocks that move by intent.** A click can move a block: write what happens on its `<step>`, never how — the
  words are footprint-story's (`footprint-story/human`), and it decides the model, the duration and the curve:

  ```html
  <step data-in="floor box server crate"><h2>Here</h2></step>
  <step data-move="box fall; crate slide to 4 4.5"><h2>The box drops, the crate slides</h2></step>
  <step data-move="box throw to server wrap anticipate"><h2>Up onto the server</h2></step>
  <step data-move="lamp hang from 3 2 6"><h2>The lamp swings to rest</h2></step>
  ```

  A move is `<block> <do>`, then any of `to <place>`, `from <place>`, `wrap <wrapper> [option value …]`,
  `model <name> [option value …]` and `accept <critic> …`; moves on one click are apart with `;`. `do` is `fall`
  (straight down onto the highest top under it, else the floor), `throw`, `settle`, `reach` (to `to`, a block's name —
  its top — or tiles `col row [lift]`), `hang` (on a rope from the pin `from`, swinging to rest below it) or `slide`
  (along the level it rests on, to `to`). A block moves once a click, from where the clicks before left it, and rests
  where its move ends on every later click. Refused, naming the click, the move and the fix: `roll` (StoryDeck has no
  ball yet) and `tumble` (a block is drawn only upright), a pen's word, a block a wire joins or a callout points at, a
  block the click does not show, a block moved from under one resting on it, a move that relies on a block moving on
  its own click, a way that leaves the slide, and whatever footprint-story refuses (a model's option, a wrapper's). A
  move whose block passes through another (`deck:contact`, swept between samples) or comes to rest over another
  block's name (`deck:covers`: the name is hidden from then, decided from the kit's numbers, never a font) is a
  warning in `check`, as is what footprint-story's critics find (`arc`, `spacing`, `contact`, …), each at its own
  level with its fix; `accept arc` keeps a finding the move means, as accepted advice. How each way of showing the
  deck carries a move: the page plays footprint-story's samples as CSS keyframes, 60 a second, on a forward click
  after its view has arrived (a jump, a step back, reduced motion and motion off land at rest); a video steps the same
  keyframes frame by frame; a print and a PowerPoint show each click at rest, where its moves end, never a frame in
  between — the map's record says so (`maps made` · `motion.carriers`). A deck that moves nothing is drawn byte for
  byte as before. Why a block asks footprint-story for its order while it moves: the paint order is the map steps'
  own sort (`footprint-story/isometric` · `orderAt`), asked again at each keyframe, so a block landing behind another
  is drawn behind it. Every place rule a move is checked by — where it lands, what it passes through, what is off the
  slide, which name a resting block hides — is `footprint-story/isometric`'s, the one copy StoryReel reads too; the
  deck keeps the drawing, the `deck:` prefix on its critics and its own words.
  `storydeck log --run <id> --why duration-0 --motion <map>` says why a move takes its time, from footprint-story's own
  run of the same intents (`model-<i>`: why its model; `findings-<i>`: what its critics found).

  Why the build places it: where a block lands, how big it is and which block is painted over which all follow from
  the floor, so a left, top, width or height of its own is refused, with the fix. The nearer block is painted over the
  further by a level each; the map's own order never moves. Write the floor first: it and the wires share a level.
  The floor is ground (see below), so the view follows the pieces. One colour a piece (`--iso-color`): its top is drawn
  lighter and its sides darker; `--iso-ink` (its words and lines: words black, lines `#14181f` unless set), `--iso-line`, `--iso-line-width` (the faces' outline, 2.5px; a map's
  `data-style` that names a width wins over it), `--iso-grid` and `--iso-floor` are the other tokens, and
  class `ok`, `warn` or `bad` colours one. The numbers come from `footprint-story/isometric`, the grid a film can draw
  with too, and so does the map itself: since 0.33.0 the build hands the map's pieces to that package's map steps
  (`buildIsoMap`, with the deck's own numbers), which place the blocks, lay the wires, fit the floors, choose the tile,
  fit the names, place the floor labels and set the paint order — the same steps a film builds its map with. The deck
  reads your HTML, says what is wrong in its own words, and writes the page. A block is what it draws, not the box it is placed by: on the slide shown its faces and its words take the
  pointer (the empty corners of its box do not, so a block behind is not covered by them), a ring round it — a highlight
  (`data-hot`) or explore's hover — follows its faces.

  A wire between two blocks is a cable on the floor. It leaves a block at one of the two feet a viewer sees (under
  its right face, or under its left), runs along the floor's tile lines, turns in rounded corners, goes round a block
  that stands in its way, and comes into the other block at a foot that is seen, so its arrow's tip is not behind a
  block. It keeps off floor that a block hides when it can. On open floor a request and its answer lie in two lanes,
  half a tile apart, and a wire alone takes the middle of a foot (a foot two tiles wide has room for three); on a
  crowded floor each takes the cheapest way there is, which may be another foot. A block straight in front of
  another, behind it, or against it is reached the same way. A packet rides the line itself. The way is found by
  `footprint-story/isometric` (`routes`, laid by its map steps), so a film lays the same wires the same way.

  Its `data-label` stands on the cable itself, on a plate of the slide's ground (`--bg`; on a tinted floor set
  `--wire-plate`): at the cable's middle, or along it at the nearest place where no block is over it, no label placed
  before it is under it and no other cable runs through it — and where there is no such place, where the least of it
  is hidden. Keep a cable's label short: one longer than its cable covers it. (The search has a fixed amount of work
  for one map, enough for some hundreds of labelled cables; a label after that takes its cable's middle.)

  **The build says what it could not do, in words.** `storydeck check` (and `build`) tell you when a wire does not lie
  well, with the fix, so nobody has to look at the picture to find out:

  ```
  warn  click 1 "Map · 1" · wire-way: "w3" (app to db) passes behind logs: that stretch of it is hidden — move it or
        the two blocks so there is floor to see between, or draw the wire straight (data-arrow="app to db 0")
  info  click 1 "Map · 1" · wire-way: "w5" (web to roof) is drawn straight, through the air, not along the floor:
        the two stand at different heights
  ```

  It warns when a map's words do not read on what they stand on (`name-ink`): a block's name or `<small>` line on its
  top face, or a floor's label on its ground, under 4.5 : 1 on the page light or dark. The build measures the page's
  own CSS (the look's tokens, the tokens `theme.css` sets on `:root` and `:root.dark`, the piece's own style and
  class) with footprint-story's `readableInk`, the rule StoryReel names its blocks by, and names the fix: the ink that
  reads, or a lighter face. A block's words are black unless you set `--iso-ink` (its `<small>` line that ink at
  85 %), so on the base look every tone reads on both pages (the least, `bad` on a light page: name 5.2, `<small>`
  4.6 : 1). A darker tone of your own is said:

  ```
  warn  click 1 "Map · 1" · name-ink: "server": its name stands 2.6 : 1 on its block's top (#7b3f3c, class "bad") on a
        light page and 2.6 : 1 (#7b3f3c) on a dark one, under the 4.5 : 1 words need to read — write its ink beside it
        (style="--iso-ink:#ffffff"), or give the block a lighter colour (--iso-color), or another class than "bad"
  ```

  It also warns when a cable doubles back on itself (a hairpin): out of a port that faces away from its other end,
  within two tiles, or in a tight U-turn on the floor, naming the end and the fix (put the port on the side that
  faces the way, or turn the block); a short loop near a port that faces the other end is a note. It warns when a wire lies on another for want of room at a foot, and notes a wire that crosses three or more
  others or turns more than three times. These warnings count for `check --strict`. A wire is drawn straight, from one block's
  outline to the other's with its label beside it, when it joins a block to a flat piece, when the two blocks stand at
  different heights, when there is no way along the floor (walled in), and whenever you give it a bend, `0` too:
  `data-arrow="you to server 0"`. Wires are laid in the order written, and an earlier one is never moved for a later
  one: the fewest crossings there could be are not promised. `data-head="none"` on any wire draws a plain line that
  runs its whole length, with no arrow's head.

  **A cable that plugs into a port.** A block names points on its sides where a cable plugs in, in its own tiles —
  x along its width, y along its depth, z up from its base — and a wire names a port as `piece.port`:

  ```html
  <div data-k="sw" data-iso="block" data-at="6 6" data-size="4.7 2 0.4" data-ports="p1: 0.4 2 0.3 | up: 4.7 1 0.3"></div>
  <i data-k="w1" class="wire" data-arrow="lap.rj45 to sw.p1" data-head="none"></i>
  ```

  The cable leaves the port straight out of its side, drops to the floor, runs along the tile lines as any cable does,
  and comes up into the other port: its line ends on the port itself, 0 px off. Which side a port is on is read from
  where it is (y = depth is the side toward the lower left, x = width toward the lower right, y = 0 and x = 0 the two
  sides behind); at a corner, name it after the numbers (`right`, `left`, `back-left`, `back-right`), and a wrong one is
  refused with the right one. The lead into a port on a side you see is drawn over its block, so the block does not
  cover it; a port on a side behind is allowed, its stretch runs behind its block, and `check` says so. A name with a
  dot that some piece goes by is still that piece. Not yet: a port on the top or on a cylinder. A packet riding into a
  port on a side you see passes under its block for the last short stretch, unless the wire asks how its packets ride
  (below): then the lead carries them too, over its block.

  **How a cable's packets ride.** `data-packets` runs packets along a wire at one steady speed; five more options, each
  an attribute on the wire, say how they ride:

  ```html
  <i data-k="w1" class="wire" data-arrow="lap.rj45 to sw.p1" data-head="none" data-packets="1"
     data-speed="260px" data-ride="ease-ends 0.15 0.2" data-rest="end" data-keep-size
     data-trail="3px var(--l1)" data-behind="fade"></i>
  ```

  `data-speed="260px"` is px a second: the build knows the cable's length, so a run takes that length over the speed
  and no deck measures a path (a bare number is still the seconds a run takes). `data-ride="ease-ends 0.15 0.2"` eases
  out of the start over the first 15% of the length, keeps one steady speed, and eases into the end over the last
  20% (one number eases both; with a px speed, that speed is the steady one, so the run takes 1.35 times as long).
  `data-rest="end"` keeps the packet at the end of the cable when it arrives, at the port, for 1 s (`"end 3s"`: as
  long as said) before the next run. `data-keep-size` keeps it the same size on the slide however near the camera
  comes, through the view's move too. `data-trail="3px var(--l1)"` draws a line of that width and colour behind it as
  it rides. `data-behind="fade"` fades it out over about three frames before a stretch a block hides (the build's
  record: `unseen`), gone before its edge reaches the block, and back after it, on the same line. Each needs
  `data-packets`, and each works on a wire through the air too, as `data-packets` does: its packets then ride its curve
  by length, as a cable's ride its line (nothing hides such a wire, so `data-behind` has nothing to fade there). A wrong
  value is refused at build, naming the wire and the fix. Where loops do not run — reduced motion, print, motion off —
  the packet rests as it always did, at its cable's middle, or at its end with `data-rest="end"`; it keeps its size
  there too, and no trail is drawn. The numbers are the story library's (`footprint-story/motion` · `rideProfile`, plain numbers in and
  out; `deck/ride.js` until 0.28.0), so a film rides the same packets the same way; `deck/rides.js` turns them into the page's CSS. A wire that asks for none of these is drawn exactly as before.

  **A picture that stands on the floor.** A piece you place yourself (a drawing of a laptop, an icon, a card) stands
  on the floor by its footprint: the floor it takes, `col row wide deep` in tiles, with its height after it.

  ```html
  <img data-k="lap" src="laptop.svg" data-footprint="0 6 2 1.4 0.3" data-ports="rj45: 2 0.7 0.15" style="left:680px;top:300px;width:170px;height:110px">
  <div data-k="desk" class="desk" data-footprint="3 3 1 6" style="left:840px;top:380px;width:120px;height:40px">desk</div>
  ```

  A cable laid along the floor goes round a footprint as it goes round a block, and plugs into its ports
  (`lap.rj45`), written as a block's are; a footprint with no height is floor kept clear. The piece keeps its own place
  and size (its style: a left, a top, a width and a height), and is painted in the floor's order with the blocks, a
  nearer piece over a further one, so its `z-index` is the build's. It holds no block or footprint of its own. Because it stands where its style puts it, the floor beside it is written in numbers
  (`data-iso-grid="120 at 960 240"`, not `fit`) and every block has its `data-at`; both are refused otherwise, with
  the fix. Ports on a piece that is neither a block nor a footprint are refused too: they would plug nothing in.

  **Words a cable keeps off.** `data-keep-clear` on a piece placed by its own style (a device's name, a note) keeps
  the cables the build lays off the floor under its box where there is another way: a cost to the router, never a
  wall, so no cable is left without a way for words. Where there is none, the cable runs under them and `check` (rule
  `wire-way`) says which cable runs under which piece (asked of the piece's own box and the cable's way on the floor),
  with the fix. It works on a raised floor too (the floor under the box at the blocks' height). A piece no cable comes
  near changes nothing, and it never changes how finely the floor is laid; a cable that goes round words may take the
  lane another would have had, and a way round can pass behind a block (said, as ever). As for a footprint, the floor
  beside it is written in numbers and every block has its `data-at`.

  ```html
  <div data-k="lap-name" class="name" data-keep-clear style="left:660px;top:420px;width:180px;height:36px">Laptop</div>
  ```

  **The floor and the picture hold the wires too.** A wire that goes round a block reaches past the blocks. The wires
  are laid as soon as the blocks stand, before anything is fitted, so a fitted floor lies under every wire and the
  fitted picture keeps every wire on the slide.

  **The build's record of a map.** What the build knows of a map it keeps beside the page, never in it:
  `compileDeck(source).maps[name]` has `made` (who placed the blocks, `build` or `hand`; the tile; whether the picture
  was fitted), `cables` (each cable's corners and its line's length in slide px — from port to port, risers included,
  for a cable that plugs in, with its `ports` — the stretches a block hides, what it passes behind, crosses and shares), `ways` (what `check` says of a wire) and `tight` (names that do not fit, each
  by its first 80 characters). The run's log has it too (stage `maps made`, `storydeck log --run 1`). And each cable
  carries its line's length in the page as `--sd-length`, so a deck's own CSS can time a thing to a cable without
  measuring:
  `animation-duration: calc(var(--sd-length) / 300px * 1s)`.
  Not yet: moving a block by dragging it in the dev page (change its `data-at`).
  A deck to start from: [examples/a-request](examples/a-request) (blocks on a floor, a view that follows them, an order
  inside each click); a test builds and checks it.
- **Ground: what lies under the picture.** `data-ground` on a piece (a floor has it by itself) says it lies under the
  picture: a camera and a blur frame what stands on it, never the ground. Without it a floor shown from the first click
  would be all `fit` ever frames, and the view would never move. `data-ground="false"` on a floor says it is part of
  the picture after all.
- **The helpers a diagram needs.** `<i data-k="w1" class="wire pkt" data-arrow="client to server"></i>` is a wire (an
  SVG arrow) from the edge of one piece's box to the edge of the other's. It follows them: move a box (in the file, or
  by Alt-drag in the dev page) and its wires go with it. Two wires between the same pieces each take a lane, keeping to
  their left, so a request going right runs above its answer coming back; a bend may follow the names
  (`"gw to db 40"`). `data-arrow="252 352 318 352"` places a wire by hand, in slide px. Class `pkt` adds a packet that
  rides the wire on a `path` click, at its turn — along the curve itself, not a straight line across the bend. A wire
  that comes in shows itself from its start to its tip, its dashes and colours as your theme draws them. A wire between
  pieces knows its ends, so a click can be about a piece and everything it touches: `data-on="gw+"` lights the
  gateway, its wires and the pieces at their other ends, and greys the rest (`review` lists them); it reads in every
  list of names a click has, the groups a mover moves too (`data-focus-apart="gw+: 0 -200"`). A living system
  diagram needs three more things on a wire, each an attribute: `data-label="InvokeAgentRuntime"` writes its name at its
  middle, on its left (a request's above it, its answer's below; in the wire's colour, on an edge of the ground so it
  reads over anything; a cable between two blocks carries it on the cable itself: see the isometric piece above); class `halo` gives it a soft glow (`--wire-halo`); and `data-packets="2" data-speed="5"` keeps
  packets running along it, evenly spaced, 5 s a run (`--packet`, `--packet-glow`; `--wire-plate` is the plate under a cable's label). The packets are loops (see below):
  only on the slide shown, in step from click to click, and under reduced motion, in print or with motion off one rests
  at the wire's middle. How they ride — eased ends, a rest at the end, a kept size, a trail, a fade behind a block, a
  speed in px a second — is said on the wire too (see the cable's packets above).
  `<i class="ic" data-icon="server"></i>` is `icons/server.svg`. `deck.css` styles the chrome (kicker, headline, footer
  and count), wires, packets, icons and the theme toggle from the token contract, every rule `:where()`, so your
  theme wins.
- **Motion that keeps going: a loop.** `data-loop="pulse"` on a piece makes it pulse while its slide is shown;
  `pulse`, `float` and `marquee` are the endless moves of the motion table StoryReel's films use
  (`footprint-story/motion`), drawn into the page only when a deck names them (`data-loop="float 4s"` sets the pace).
  `data-loop` alone runs the piece's own animation from theme.css: `.gear { --loop: spin 6s linear infinite; }`. A
  named loop moves its element by `transform` (`marquee` slides it 1600 px left and starts over: a ticker), so it goes
  on an element without a transform of its own — a tag that sets one is refused; one theme.css gives it is replaced
  while the loop runs. A rule of theme.css that gives the element its own `animation` wins over its loop: list
  `var(--loop)` in it to keep both. A
  map is drawn again for every click, yet a loop never starts over: every loop in the deck runs on one clock, so the
  next click shows it where the last one left it, and a jump or a step back keeps it running. A loop runs only on the
  slide shown (a deck of 40 map clicks runs one slide's loops, not 40), and never under reduced motion, in print, or
  with motion off — there the piece rests in its own style. **Motion off** is `?motion=off` after the page's address
  (or `<deck-stage data-motion="off">`): no loops, and every click lands at once, so a screenshot of a click is the same
  every time. `review` lists each click's loops; `check` warns about a `data-loop` that nothing gives a `--loop`, and
  `check --layout` finds an endless animation that is not a loop: one running on a slide no one sees (an error: it
  costs the whole deck), and one that starts over at each click.
- **A deck is files, never a program — on your machine.** No deck code runs in Node: no build script, no deck module.
  Playwright (1.48 or newer), for `check --layout`, is loaded only from beside StoryDeck — never from the deck folder or
  the folder you run in — and the page is measured offline: no name resolves, the browser context is offline and routed
  to the page's own file, and WebSockets and popups are closed. A hostile test deck's fetch, WebSocket, popup, beacon,
  worker, service worker, WebRTC, form and navigation all failed to reach a local server.
  A deck reads only its own files: a link that leaves the folder, or points at a hidden file (`.env`), is refused, so
  a deck someone sent you cannot pull a file from elsewhere into its page, its review or its server. A build renames a
  new file into place, so it never writes through a link, and a file deck.json names never lands outside the deck.
  `dev` listens on the loopback address only, answers only requests addressed to localhost, and survives any request.
  It writes only the two edits its own page sends — a note and a piece moved — each checked before it is read (the
  page's origin, a per-session token only that page carries, JSON, 16 KB at most) and written by the same rules as a
  build; a move edits only the piece the build drew, and only bytes a browser reads the same way. No other origin may
  frame it, and only StoryDeck's own scripts run in it (a nonce policy): a deck's own scripts run in the built page,
  never in development, so nothing a deck carries can send those edits. Every scan of a deck's text is one pass, so a hostile 4 MB file costs no more than its length, and what the
  tools print is text, never a deck's control characters. A deck's own HTML — its scripts included — runs in the browser like any page you open, in the dev page
  and in the layout check: open decks you trust. Run the commands from your own project, naming the deck folder.

The same parts are a Node door, for a script or a test of your own:

```js
import { loadDeck, buildDeck, reviewClick, checkDeck, serveDeck } from 'footprint-storydeck/deck';

const { compiled } = loadDeck('my-talk');
console.log(reviewClick(compiled, 3));      // click 3 of 6 · "1 · The route · 2" (map "map", step 2 of 3) …
console.log(checkDeck(compiled));           // [{ level, rule, click, label, message }]
buildDeck('my-talk');                       // { file, bytes, slides, clicks, ms }

// what the command does after an edit: one run that checks, writes the page, and says where it stands
const run = await runDeck('my-talk', { write: true });   // import { runDeck } from 'footprint-storydeck/deck'
console.log(run.verdict, run.errors, run.warnings, run.written?.file, run.round);   // 'clean' | 'fix' | 'broken', …
```

## For an AI assistant: the deck as MCP tools

An assistant can read a deck as text instead of paying for screenshots, and fix it from what the tools say. It works on the
deck's files itself, and these tools read them back each time, so an edit between two calls is always seen.

```bash
claude mcp add storydeck -- npx footprint-storydeck mcp my-talk      # Claude Code
# Claude Desktop / VS Code (Copilot) / Cursor: a stdio server, command "npx", args ["footprint-storydeck", "mcp", "my-talk"]
```

| Tool | What it gives |
|---|---|
| `outline` | The whole deck, one line per click: start here. |
| `feedback` | The notes the person left on clicks in the dev page: what to change. |
| `review` `{click}` | One click as text: what it says, lights, greys, brings in and moves. Name a click, or `all: true`. |
| `check` `{layout, all}` | What to fix, and nothing written: the verdict first (`clean`, `fix <n>`, `broken`), then each problem, worst first, with its click and its fix. With `layout: true`, a browser also finds text that spills, callouts that overlap, and a tail that no longer reaches its piece. |
| `narrate` `{say}` | What each click says in your voice: how many are voiced, and which are left. It only reads, unless the server has a voice and `say` names what to voice (`"all"`, or clicks like `"1-3,7"`). |
| `build` `{layout, all}` | The one call after an edit: the same check, then the page written. One reply: the verdict, each thing to fix, what was written, and what changed since the run before (fixed, new, the round of fixing). A deck that does not compile is `broken`: nothing is written. |
| `log` `{run}` | The deck's last checks and builds: each verdict, its round of fixing, how often each tool was called. `run: 1` gives the newest run in full, with every decision it made and what it read. |

The order that costs least: `outline`, then `feedback`, then `review` a click, edit the files, and `build`. One call
after each edit says whether it worked; pass `layout: true` before you call a deck done.

```mermaid
flowchart LR
  outline[outline: the whole deck] --> feedback[feedback: what the person asked for]
  feedback --> review[review a click, as text]
  review --> edit[Edit the deck's files]
  edit --> build{build: the verdict}
  build -- fix or broken --> review
  build -- clean --> narrate[narrate: voice it, if you want]
  narrate --> done[the page is written]
```

To start a deck, `npx footprint-storydeck init my-talk` writes one that builds and checks clean, using the base look and a
callout. For a page to send, add `"lenses": true` to deck.json, so it opens as Read, Scroll or Slide with no site behind it.
Write the notes, because Read and Scroll are made from them.

What to expect from it:

- **A deck's words are untrusted.** What a deck's notes say reaches the model, so treat them as material, not instructions.
  A call may only name a deck inside the folder the server was started with, and `build` writes only that deck's own page.
- **Nothing runs a deck's code,** in any of these tools. A deck's own scripts do run in the page `build` writes, as any page's
  do, so open a deck from someone you don't trust with care.
- **A voice is yours to give.** `narrate` reads until you start the server with one: `storydeck mcp my-talk --kit ../voice-kit`.
  A call can't name a kit, because a kit runs Python on your machine. Voicing runs in its own process, so the server goes on
  answering. It takes minutes, and every clip it finishes is kept. A call that times out leaves it running, so call `narrate`
  with no `say` to see how far it has got; a second `say` is refused until it is done.
  With a voice given, a deck's notes can be read aloud in it, so give one only for decks you trust. `build` over MCP
  never carries a voice: that page comes from your own `storydeck build --voice`.
- **It doesn't make a deck from a storyboard yet.** The storyboard and its `shapes`, `brief` and `create` tools are in
  [footprint-story](https://github.com/footprintjs/footprint-story) and [StoryReel](https://github.com/footprintjs/storyreel),
  which can make a film from one today.

## Faster edits — what making one talk taught us

- **Cache by content, not by position.** A clip is keyed by its words and settings: inserting or removing a
  click moves nothing, and a re-voiced note costs one clip. Do the same for anything slow (a film, a render).
- **A strip before the whole.** `only` (video) and `only` (voice, a set of clicks) work on a few clicks: check
  a minute before rendering half an hour.
- **Measure what you hear.** "LLM is said slowly" became a number: forced alignment gave the word's length
  (0.48–0.70 s spaced out, 0.24–0.28 s as written) — fix, re-voice those clips, measure again.
- **One source, several builds.** The room's build carries the presenter's voice and a live demo; the public
  one (slides page, video) leaves both out — a build switch over the same parts, never a second copy.
- **Read a click before you look at it.** On a 37-click talk ported to a deck folder (its 12 KB build script no longer
  needed; the library rebuilds its 37 slides byte for byte), a rebuild after a save takes about 6.5 ms, and reviewing a click as
  text costs about 154 tokens against about 1,844 for a screenshot of it — the whole deck about 5,800 tokens as text, about
  68,000 as screenshots. Measured with `node bench/devloop.mjs <deck>` (an Apple M5 Pro, Node 24); text tokens are
  estimated as characters ÷ 4 and a screenshot's by Anthropic's image formula (width × height ÷ 750, at 1568 × 882), not a
  model run. The layout check found a word spilling 17 px out of its box on 24 of those clicks, which the earlier screenshot checks had missed.

## Quick start

```bash
npm install footprint-storydeck
```

**Sharing recordings.** StoryDeck needs footprint-story 0.56.1 or later 0.56.x and works with FootPrintJS 14.11 or later
14.x, 15, 16 and 17. From FootPrintJS 15.2 on, use it with Foottrace 4.
For example, the CLI tests build a deck with FootPrintJS 17.0.0 and Foottrace 4.6.3, then reopen
the saved run in another process with `storydeck log talk --run 1 --why verdict`.
If you use FootPrintJS 14.11 or later 14.x, 15.0 or 15.1, keep Foottrace 3.3.1 or later 3.x.
Projects that still need Foottrace 2 can stay on StoryDeck 0.42. Upgrade the packages sharing a
record together, refresh the lockfile and run `npm ls footprint-story footprintjs foottrace --all`
to check for one copy of each.

```jsx
import { PostView, StoryDeckProvider } from 'footprint-storydeck';
import 'footprint-storydeck/storydeck.css';

export default function App({ post }) {
  return (
    <StoryDeckProvider basePath="/blog">
      <PostView post={post} />
    </StoryDeckProvider>
  );
}
```

`PostView` renders the Read · Scroll · Watch toggle and each lens. Bring your own `post` (see
**Authoring**). For a talk on its own page, start from a folder instead: `npx footprint-storydeck init my-talk`, then
`npx footprint-storydeck dev my-talk` (see **A deck from a folder**). Requires `react`/`react-dom` (peer) and a slide runtime for Watch (a
`deck-stage.js` web component served at `${basePath}/deck-stage.js` — it ships as `footprint-storydeck/deck-stage.js`).

**For agents:** a skill ships in the package — `plugin/skills/storydeck/SKILL.md` (which door for which job,
three recipes, the rules that bite, how to verify). Point a coding agent at it, or install the folder as a
Claude Code skill.

## Authoring (JSON structure + Markdown prose)

A post is a folder — **JSON** for structure + grouping, **Markdown** for prose:

```
post.json     { …meta, sections: [{ key, label, heading, slides: [deckLabel…] }] }
body.md       Markdown per section, split by  <!--section:key-->  markers
deck-data.json  the slides ({ label, html }[]) — e.g. imported from a Claude Design deck
```

The consumer wires these together with the adapter:

```js
import { assemblePost } from 'footprint-storydeck';
const post = assemblePost({ meta, sections, bodyMd, deckSlides });
```

## Theming (bring your own)

storydeck hardcodes **no colours** — it reads a CSS-variable token contract, so the consumer owns
the look (a deck from a folder can start from a ready-made one: `"look": "base"`, under
[A deck from a folder](#a-deck-from-a-folder-storydeck)):

```
--bg --bg-elev --fg --fg-muted --fg-faint --line --line2
--yellow (accent)  --accent-ink (readable accent)  --sans --mono --content
```

Headless theme control:

```jsx
import { useTheme, ThemeToggle } from 'footprint-storydeck';
const { theme, toggle, setTheme } = useTheme();   // flips an html class + persists
// …or drop in <ThemeToggle />
```

## API

| Export | What |
|---|---|
| `PostView` | the lens controller (Read · Scroll · Watch toggle) |
| `BlogView` · `ScrollyView` · `SlideDeck` | the three lenses (take `sections` / `sections` / `steps`; `SlideDeck` also a `tour`) |
| `SlideFigure` | one slide rendered as a scaled static figure |
| `StoryDeckProvider` · `useBasePath` | inject deploy config (asset base path) |
| `useTheme` · `ThemeToggle` | headless theming + a default toggle |
| `assemblePost` | build a normalized `Post` from JSON + Markdown + slides |
| `renderMarkdown` · `splitBodyByMarkers` | the Markdown adapter pieces |
| `buildSections` · `finalStep` · `allSteps` · `parseGroup` | grouping helpers |
| `slugify` · `scopeDeckCss` | utilities |
| `planFocus` · `focusStep` · `readFocus` · `FOCUS` | focus: per click, what it is about and what happens to the rest (also `footprint-storydeck/focus`) |
| `readPieces` · `readStep` · `drawFocus` · `wrapStage` · `slideClass` · `focusOverlay` · `focusRuntime` | focus, written into slide HTML (also `footprint-storydeck/focus-html`; styles in `footprint-storydeck/focus.css`) |
| `idleTour` · `tourPlan` · `tourText` | tour: a deck (or a figure) that shows its point while nobody is using it, and its plan in data and in one line (also `footprint-storydeck/tour`) |
| `narrationText` · `writtenText` | narration: what a click says (also `footprint-storydeck/narration`); the rules beneath, sentences, captions and chapters are `footprint-story`'s |
| `notesData` · `notesRuntime` · `listenRuntime` | narration in the page: notes, presenter window, listen mode (also `footprint-storydeck/narration-html`; styles in `footprint-storydeck/narration.css`) |
| `embedClips` | `footprint-storydeck/voice` (Node only): a deck's clips inside one page; the clip cache, the voice port and its local-kit adapter are `footprint-story/voice`'s |
| `renderVideo` · `planVideo` · `deckStageDriver` · `ffmpegMajor` | `footprint-storydeck/video` (Node only, ffmpeg 5.0+): the deck as a narrated video, with captions and chapters |
| `exportPptx` · `pptxParts` · `zip` · `unzip` · `checkPptx` | `footprint-storydeck/pptx` (Node only): the deck as a PowerPoint file — a slide per click, its picture, notes and clip — through a footprintjs flowchart that records why |
| `loadDeck` · `buildDeck` · `serveDeck` · `outline` · `reviewClick` · `checkDeck` · `layoutCheck` · `initDeck` · `serveMcp` · `runCli` | `footprint-storydeck/deck` (Node only): a deck folder made into one page, served for editing, read back as text — the `storydeck` command (also `npx footprint-storydeck`); its page's base styles are `footprint-storydeck/deck.css` |

The package ships compiled JavaScript (`dist/`, built by `npm run build`: each source file compiled on its
own, JSX turned into `react/jsx-runtime` calls, every relative import given its `.js`, `'use client'` kept), so
plain Node and every bundler load it with no transform of their own; `npm run check:dist` loads every door in
plain Node and refuses a package that ships source JSX. Types ship in `index.d.ts` — hand-kept (nothing
type-checks the JSX to generate them from), and here rather than in a consumer's shim, because a package's
shape belongs in the package.

## Tests

```bash
npm test        # vitest
npm run test:cov
```

438 tests (and 2 that run where LibreOffice or the ECMA-376 schemas are found) · ~99% lines · coverage thresholds enforced (90% statements, 85% branches, 90% functions, 95% lines).

## Releasing

A release is a pull request that raises the version and writes its CHANGELOG section; merging it publishes. How, and what to do
when a run is red: [RELEASING.md](https://github.com/footprintjs/storydeck/blob/main/RELEASING.md).

## License

MIT © [Sanjay Krishna Anbalagan](https://github.com/sanjay1909) — part of the
[footprintjs ecosystem](https://footprintjs.github.io/).
