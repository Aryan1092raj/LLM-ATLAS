import { toCsv } from "./csv";

const cellOf = (value) => toCsv([{ a: value }]).split("\r\n").slice(1).join("\r\n");

test("writes a header and one line per row", () => {
  expect(toCsv([{ rank: 1, model: "A" }, { rank: 2, model: "B" }])).toBe("rank,model\r\n1,A\r\n2,B");
  expect(toCsv([])).toBe("");
});

test("quotes commas, quotes and line breaks", () => {
  expect(cellOf("a,b")).toBe('"a,b"');
  expect(cellOf('say "hi"')).toBe('"say ""hi"""');
  expect(cellOf("a\nb")).toBe('"a\nb"');
});

test("stops cells from running as formulas", () => {
  expect(cellOf("=1+1")).toBe("'=1+1");
  expect(cellOf("+cmd")).toBe("'+cmd");
  expect(cellOf("-2+3")).toBe("'-2+3");
  expect(cellOf("@SUM(A1,A2)")).toBe('"\'@SUM(A1,A2)"');
});

test("keeps plain numbers and leaves unknown values empty", () => {
  expect(cellOf(-0.03)).toBe("-0.03");
  expect(cellOf("+5")).toBe("+5");
  expect(cellOf(-1e-7)).toBe("-1e-7");
  expect(cellOf(null)).toBe("");
  expect(cellOf(undefined)).toBe("");
  expect(cellOf(0)).toBe("0");
});
