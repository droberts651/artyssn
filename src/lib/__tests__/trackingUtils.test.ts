import { describe, it, expect } from "vitest";
import { isValidTrackingNumber, trackingValidationMessage } from "../trackingUtils";

describe("trackingValidationMessage", () => {
  it("describes the accepted carrier formats", () => {
    const msg = trackingValidationMessage();
    expect(msg).toMatch(/USPS/);
    expect(msg).toMatch(/UPS/);
    expect(msg).toMatch(/FedEx/);
  });
});

describe("isValidTrackingNumber", () => {
  describe("USPS", () => {
    it("accepts 20-digit USPS numbers", () => {
      expect(isValidTrackingNumber("94001116990340001101")).toBe(true);
      expect(isValidTrackingNumber("92055901755477580935")).toBe(true);
    });

    it("accepts 22-digit USPS numbers", () => {
      expect(isValidTrackingNumber("9400111699034000110100")).toBe(true);
    });

    it("rejects 19-digit numbers", () => {
      expect(isValidTrackingNumber("9400111699034000110")).toBe(false);
    });

    it("rejects 21-digit numbers", () => {
      expect(isValidTrackingNumber("940011169903400011010")).toBe(false);
    });

    it("rejects USPS numbers with letters", () => {
      expect(isValidTrackingNumber("940011A699034000110B")).toBe(false);
    });
  });

  describe("UPS", () => {
    it("accepts valid UPS numbers starting with 1Z", () => {
      expect(isValidTrackingNumber("1Z999AA10123456784")).toBe(true);
      expect(isValidTrackingNumber("1ZABCDEF0123456789")).toBe(true);
    });

    it("is case insensitive for UPS numbers", () => {
      expect(isValidTrackingNumber("1z999aa10123456784")).toBe(true);
    });

    it("rejects UPS numbers shorter than 18 chars", () => {
      expect(isValidTrackingNumber("1Z999AA101234567")).toBe(false);
    });

    it("rejects UPS numbers longer than 18 chars", () => {
      expect(isValidTrackingNumber("1Z999AA1012345678900")).toBe(false);
    });

    it("rejects numbers starting with 1Z but wrong length", () => {
      expect(isValidTrackingNumber("1Z12345")).toBe(false);
    });
  });

  describe("FedEx", () => {
    it("accepts 12-digit FedEx numbers", () => {
      expect(isValidTrackingNumber("123456789012")).toBe(true);
    });

    it("accepts 15-digit FedEx numbers", () => {
      expect(isValidTrackingNumber("123456789012345")).toBe(true);
    });

    it("accepts 20-digit FedEx numbers", () => {
      expect(isValidTrackingNumber("12345678901234567890")).toBe(true);
    });

    it("rejects 13-digit numbers (not a valid length)", () => {
      expect(isValidTrackingNumber("1234567890123")).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("trims whitespace before validating", () => {
      expect(isValidTrackingNumber("  123456789012  ")).toBe(true);
    });

    it("rejects empty string", () => {
      expect(isValidTrackingNumber("")).toBe(false);
    });

    it("rejects obviously invalid input", () => {
      expect(isValidTrackingNumber("not-a-tracking-number")).toBe(false);
      expect(isValidTrackingNumber("ABC123")).toBe(false);
    });
  });
});
