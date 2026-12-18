import { svg, type SVGTemplateResult } from "lit";
import { cssColor } from "./css-safe";
import type { Wall, WallTexture } from "./types";

export const wallTextures = ["brick", "wood", "concrete", "tile"] as const;
const tones: Record<WallTexture, string> = {
  brick: "#b86349", wood: "#bb9264", concrete: "#aaaead", tile: "#dce6e6",
};

export function finish(w: Wall, side: "left" | "right") {
  const name = w[`${side}Texture`];
  const texture = name && wallTextures.includes(name) ? name : undefined;
  const color = cssColor(w[`${side}Color`]) ?? (texture && tones[texture]);
  return color ? { color, texture } : undefined;
}

// A hard stop at the centreline follows the skin's stroke width, even on diagonals.
export function planFinish(w: Wall, id: string) {
  if (w.divider || w.kind === "railing") return;
  const left = finish(w, "left"), right = finish(w, "right");
  if (!left && !right) return;
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  const skin = "var(--fp-skin-wall, var(--primary-text-color, #212121))";
  return {
    style: `stroke:url(#${id});`,
    defs: svg`<defs><linearGradient id=${id} gradientUnits="userSpaceOnUse"
      x1=${w.x1 + dy} y1=${w.y1 - dx} x2=${w.x1 - dy} y2=${w.y1 + dx}>
      <stop offset="50%" stop-color=${left?.color ?? skin} />
      <stop offset="50%" stop-color=${right?.color ?? skin} />
    </linearGradient></defs>`,
  };
}

export function sideLabel(w: Wall, side: "left" | "right"): string {
  const sign = side === "left" ? 1 : -1;
  const angle = Math.atan2(sign * (w.x1 - w.x2), sign * (w.y2 - w.y1));
  const names = ["right", "bottom right", "bottom", "bottom left", "left", "top left", "top", "top right"];
  return (side === "left" ? "Left" : "Right") + " · " + names[(Math.round(angle * 4 / Math.PI) + 8) % 8];
}

export interface FaceFinish {
  color: string;
  texture?: WallTexture;
  transform: string;
  right: boolean;
}

// In plan coordinates the screen-facing normal points towards (+x,+y).
// Map a pattern unit to one cm along the wall or one cm upwards (-1,-1).
export function visibleFinish(w: Wall, dx: number, dy: number, half: number): FaceFinish | undefined {
  const right = dx > dy;
  const style = finish(w, right ? "right" : "left");
  if (!style || Math.abs(dx - dy) < 1e-6) return;
  const offset = right ? half : -half;
  return { ...style, right,
    transform: `matrix(${dx} ${dy} -1 -1 ${w.x1 - dy * offset} ${w.y1 + dx * offset})` };
}

export function finishPattern(id: string, face: FaceFinish): SVGTemplateResult {
  const { texture, color, transform } = face;
  const [width, height] = texture === "brick" ? [24, 16] : texture === "tile" ? [30, 30]
    : texture === "wood" ? [32, 96] : [50, 50];
  const detail = texture === "brick"
    ? svg`<path d="M0 .5H24 M0 8.5H24 M.5 0V8 M12 8V16" stroke="#fff" opacity=".58"/>`
    : texture === "tile"
    ? svg`<path d="M0 .5H30 M.5 0V30" stroke="#000" opacity=".32"/>`
    : texture === "wood"
    ? svg`<g opacity=".28" stroke="#301d0d" fill="none">
        <path d="M.6 0V96 M16 0V96"/>
        <path stroke-width=".45" d="M5 0Q3 30 7 45T5 96 M23 0Q28 24 23 48T23 96 M11 0V96"/>
        <ellipse cx="9" cy="45" rx="1.5" ry="5"/></g>`
    : svg`<path d="M0 .5H50 M.5 0V50" stroke="#000" opacity=".14"/>
        <g fill="#000" opacity=".25"><circle cx="7" cy="7" r="1.1"/><circle cx="43" cy="43" r="1.1"/></g>`;
  return svg`<pattern id=${id} patternUnits="userSpaceOnUse" width=${width} height=${height}
    patternTransform=${transform}><rect width=${width} height=${height} fill=${color}/>${detail}</pattern>`;
}
