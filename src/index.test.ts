// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import "./index";

/**
 * Both element names must stay registered: the current one is what the config
 * generator and the docs produce, the pre-rename one keeps dashboards written
 * before the Home Plan rename loading.
 */
describe("element registration", () => {
  it("registers the current element name", () => {
    expect(customElements.get("home-plan-card")).toBeDefined();
  });

  it("keeps the pre-rename element name as a working alias", () => {
    const CurrentCard = customElements.get("home-plan-card");
    const LegacyCard = customElements.get("easy-floorplan-card");
    expect(LegacyCard).toBeDefined();
    // A legacy tag must build the same card: the alias subclasses it.
    expect(LegacyCard!.prototype).toBeInstanceOf(CurrentCard!);
  });
});
