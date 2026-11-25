import { describe, expect, it } from "vitest";
import { apiAmountToUnits, piToUnits, unitsToPi, unitsToSdkAmount, UNITS_PER_PI } from "./amount";

describe("piToUnits", () => {
  it("parses whole and fractional Pi exactly", () => {
    expect(piToUnits("1")).toBe(UNITS_PER_PI);
    expect(piToUnits("0.01")).toBe(100_000);
    expect(piToUnits("3.1415926")).toBe(31_415_926);
  });

  it("rejects more than 7 decimals, negatives and junk", () => {
    expect(() => piToUnits("0.00000001")).toThrow();
    expect(() => piToUnits("-1")).toThrow();
    expect(() => piToUnits("1e3")).toThrow();
    expect(() => piToUnits("")).toThrow();
  });

  it("avoids float drift that naive math would introduce", () => {
    // 0.1 + 0.2 !== 0.3 in floats; in units it is exact.
    expect(piToUnits("0.1") + piToUnits("0.2")).toBe(piToUnits("0.3"));
  });
});

describe("unitsToPi", () => {
  it("formats with trailing zeros trimmed", () => {
    expect(unitsToPi(100_000)).toBe("0.01");
    expect(unitsToPi(UNITS_PER_PI * 12)).toBe("12");
    expect(unitsToPi(1)).toBe("0.0000001");
  });

  it("round-trips", () => {
    for (const s of ["0.01", "1", "250.5", "0.0000001", "99999.9999999"]) {
      expect(unitsToPi(piToUnits(s))).toBe(s);
    }
  });
});

describe("API and SDK amounts", () => {
  it("maps the Pi API's float amount to the same units as our string amount", () => {
    expect(apiAmountToUnits(0.01)).toBe(piToUnits("0.01"));
    expect(apiAmountToUnits(0.1 + 0.2)).toBe(piToUnits("0.3"));
  });

  it("produces the number createPayment expects", () => {
    expect(unitsToSdkAmount(100_000)).toBe(0.01);
  });
});
