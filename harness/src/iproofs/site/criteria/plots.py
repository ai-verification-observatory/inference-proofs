from typing import Any

"""A bar chart's parts: what the criteria draw of Fidelity. Moved from web/draw/plots.py."""


VB = 1000  # a bar's length in user units, at the largest value it is drawn beside


MIN = 4  # a part shorter than this, in user units, is also marked by a line where it ends


ZERO = 0  # the value at a bar's start: every bar is drawn from zero (RFC-0018 Q50)


def svg(cls: str, h: Any, body: Any) -> str:
    return (
        f'<svg class="{cls}" viewBox="0 0 {VB} {h}" preserveAspectRatio="none" '
        f'aria-hidden="true" focusable="false">{body}</svg>'
    )


def hbar(segs: Any, top: Any, h: Any = 12, cls: str = "hb") -> str:
    """One bar of consecutive parts, each (value, class), on the scale where `top` fills the box;
    a hairline track under it shows the scale's end. Class "bc" is drawn as an outline. Every
    part is drawn at its own length; one too short to see is marked by a line where it ends (a
    position on the scale, never drawn longer than its value)."""
    out = [f'<rect class="tk" y="{h / 2 - 0.5:g}" width="{VB}" height="1"/>']
    x, cuts, nibs = 0.0, [], []
    for v, c in segs:
        w = VB * v / top if top else 0
        if c == "bc":
            out.append(
                f'<rect class="bc" x="{x:.2f}" y=".75" width="{w:.2f}" height="{h - 1.5:g}"/>'
            )
        else:
            out.append(f'<rect class="{c}" x="{x:.2f}" width="{w:.2f}" height="{h}"/>')
        x += w
        cuts.append(x)
        if w < MIN:
            nibs.append(f'<line class="nib {c}" x1="{x:.2f}" x2="{x:.2f}" y2="{h}"/>')
    out += [f'<line class="cut" x1="{c:.2f}" x2="{c:.2f}" y2="{h}"/>' for c in cuts[:-1]]
    return svg(cls, h, "".join(out + nibs))
