import { describe, expect, it } from "vitest";
import { Step3Evaluation } from "./Step3Evaluation.jsx";
import { useJourneyState } from "../hooks/useJourneyState.js";

describe("rede · jornada", () => {
  it("a avaliação e o estado existem", () => {
    expect(Step3Evaluation).toBeTruthy();
    expect(typeof useJourneyState).toBe("function");
  });
});
