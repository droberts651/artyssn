import { describe, it, expect } from "vitest";
import { getErrorMessage } from "../errorUtils";

describe("getErrorMessage", () => {
  describe("Postgres errors", () => {
    it("hides duplicate key violation", () => {
      const err = new Error("duplicate key value violates unique constraint");
      expect(getErrorMessage(err)).toBe("This already exists — please check for duplicates.");
    });

    it("hides permission denied", () => {
      const err = new Error("permission denied for table orders");
      expect(getErrorMessage(err)).toBe("You don't have permission to do that.");
    });

    it("hides foreign key violation", () => {
      const err = new Error("violates foreign key constraint");
      expect(getErrorMessage(err)).toBe("This action couldn't be completed. A related record is missing.");
    });
  });

  describe("Auth errors", () => {
    it("handles expired JWT", () => {
      const err = new Error("JWT expired");
      expect(getErrorMessage(err)).toBe("Your session has expired. Please sign in again.");
    });

    it("handles invalid credentials", () => {
      const err = new Error("invalid login credentials");
      expect(getErrorMessage(err)).toBe("Invalid email or password. Please try again.");
    });
  });

  describe("Stripe errors", () => {
    it("handles card declined", () => {
      const err = new Error("card_declined");
      expect(getErrorMessage(err)).toBe("Your card was declined. Please try a different payment method.");
    });

    it("handles expired card", () => {
      const err = new Error("expired_card");
      expect(getErrorMessage(err)).toBe("Your card has expired. Please use a different card.");
    });

    it("handles insufficient funds", () => {
      const err = new Error("insufficient_funds");
      expect(getErrorMessage(err)).toBe("Your card has insufficient funds.");
    });
  });

  describe("fallback behavior", () => {
    it("returns default fallback for unknown errors with technical jargon", () => {
      // Contains "postgres", one of the TECHNICAL_INDICATORS substrings, so it's
      // hidden even though no ERROR_MAP pattern matches it directly.
      const err = new Error("Unexpected failure in the postgres connection layer");
      expect(getErrorMessage(err)).toBe("Something went wrong. Please try again.");
    });

    it("accepts a custom fallback message for unknown technical errors", () => {
      const err = new Error("pg_connection timeout");
      expect(getErrorMessage(err, "Could not load orders.")).toBe("Could not load orders.");
    });

    it("handles null/undefined gracefully", () => {
      expect(getErrorMessage(null)).toBe("Something went wrong. Please try again.");
      expect(getErrorMessage(undefined)).toBe("Something went wrong. Please try again.");
    });

    it("shows short safe messages directly", () => {
      const err = new Error("File is too large.");
      expect(getErrorMessage(err)).toBe("File is too large.");
    });

    it("hides long raw error messages", () => {
      const longErr = new Error("a".repeat(200));
      expect(getErrorMessage(longErr)).toBe("Something went wrong. Please try again.");
    });

    it("passes rate limit message through unchanged", () => {
      const err = new Error("Too many requests — please slow down.");
      expect(getErrorMessage(err)).toBe("Too many requests — please slow down.");
    });
  });
});
