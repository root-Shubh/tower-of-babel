import { fireEvent, render, screen } from "@testing-library/react";
import { loadCorePack } from "../content/library";
import { buildIndex } from "./index";
import { SearchView } from "./SearchView";

const index = buildIndex(loadCorePack());

function submit(text: string) {
  fireEvent.change(screen.getByLabelText(/Search floors/), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

describe("SearchView", () => {
  it("shows a hint before any search", () => {
    render(<SearchView index={index} onSearched={() => {}} onOpen={() => {}} />);
    expect(screen.getByText(/Try a word/)).toBeInTheDocument();
  });

  it("records the search and lists results when submitted", () => {
    const searched: Array<[string, number]> = [];
    render(
      <SearchView index={index} onSearched={(q, n) => searched.push([q, n])} onOpen={() => {}} />,
    );
    submit("bronze");
    expect(searched[0]?.[0]).toBe("bronze");
    expect(screen.getByRole("group", { name: "Narrow by kind" })).toBeInTheDocument();
    expect(document.querySelectorAll(".search__hit").length).toBeGreaterThan(0);
  });

  it("narrows results to one kind", () => {
    render(<SearchView index={index} onSearched={() => {}} onOpen={() => {}} />);
    submit("water");
    fireEvent.click(screen.getByRole("button", { name: /^Floors \(/ }));
    document.querySelectorAll(".search__kind").forEach((el) => {
      expect(el).toHaveTextContent("Floor");
    });
  });

  it("opens a hit", () => {
    const opened: string[] = [];
    render(
      <SearchView index={index} onSearched={() => {}} onOpen={(hit) => opened.push(hit.doc.id)} />,
    );
    submit("electricity");
    fireEvent.click(document.querySelector(".search__hit") as HTMLElement);
    expect(opened).toHaveLength(1);
  });
});
