import { describe, expect, it } from "vitest";
import { withTls } from "./url";

describe("withTls", () => {
  it("encrypts connections to other machines", () => {
    const url = new URL(withTls("postgresql://user.ref:p%40ss@db.example.com:6543/postgres"));
    expect(url.searchParams.get("sslmode")).toBe("require");
    expect(url.searchParams.get("uselibpqcompat")).toBe("true");
    expect(url.password).toBe("p%40ss");
    expect(url.port).toBe("6543");
  });
  it("leaves local databases and an explicit sslmode alone", () => {
    for (const s of ["postgres://a@localhost:5432/x", "postgres://a:b@db.example.com/x?sslmode=verify-full"]) {
      expect(withTls(s)).toBe(s);
    }
  });
});
