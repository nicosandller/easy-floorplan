import { AreaFloorplanCard } from "./area-card";
import { FloorplanCard } from "./floorplan-card";
import "./editor";
import { version } from "../package.json";

export { FloorplanCard, AreaFloorplanCard };

// Register the card in Home Assistant's "Add card" picker.
const w = window as unknown as { customCards?: unknown[] };
w.customCards = w.customCards || [];
w.customCards.push({
  type: "home-plan-card",
  name: "Home Plan",
  description:
    "Draw a floorplan with walls, doors, windows, furniture and text, then place device/light controls with a visual editor.",
  preview: true,
  documentationURL: "https://github.com/motaviegas/home-plan",
});

w.customCards.push({
  type: "home-plan-area-card",
  name: "Home Plan Area",
  description: "Share an existing floorplan with independent view settings. Configure the source in YAML.",
  preview: false,
  documentationURL: "https://github.com/motaviegas/home-plan/blob/main/docs/shared-floorplan.md",
});

// eslint-disable-next-line no-console
console.info(
  `%c HOME-PLAN %c ${version} `,
  "background:#03a9f4;color:#fff",
  "color:#03a9f4"
);
