import { expect, test } from "@playwright/test";
import { bySimilarity } from "../../src/lib/similar-names";

const named = (...names: string[]): { name: string }[] => names.map((name) => ({ name }));

const similarTo = (name: string, ...names: string[]): string[] => bySimilarity(name, named(...names)).similar.map((player) => player.name);

test("a short name, a slip of the keys and a shared surname are each similar", () => {
  for (const [typed, known] of [
    ["Jon Oak", "Jonathan Ash"],
    ["Micheal Oak", "Michael Ash"],
    ["Ana-Maria Smyth", "Rex Smith"],
    ["pip QUILL", "Philippa Quill"],
    ["Zoë", "ZOË Sage"],
  ]) {
    expect(similarTo(typed, known), `${typed}, ${known}`).toEqual([known]);
  }
});

test("names with nothing in common aren't, nor are two letters or a different short word", () => {
  for (const [typed, known] of [
    ["Nell Oak", "Pip Quill"],
    ["Jo Oak", "Joanna Ash"],
    ["Tom Oak", "Tim Ash"],
    ["?", "Pip Quill"],
  ]) {
    expect(similarTo(typed, known), `${typed}, ${known}`).toEqual([]);
  }
});

test("the closest come first, and everyone else keeps their order", () => {
  const { similar, others } = bySimilarity("Mike Smith", named("Alex Ash", "Mike Oak", "Michael Smith", "Mike Smyth", "Pip Quill"));
  expect(similar.map(({ name }) => name)).toEqual(["Mike Smyth", "Mike Oak", "Michael Smith"]);
  expect(others.map(({ name }) => name)).toEqual(["Alex Ash", "Pip Quill"]);
});
