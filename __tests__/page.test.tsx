import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import LinkManager from "@/components/LinkManager";
import { checkAllLinks, createFolder, deleteFolder, deleteForever, moveFolder, setFolderPinned, emptyTrash, removeLinks, restoreFolder, restoreLinks, setReadDates, markLinksRead, moveLinksToFolder, moveToFolder, renameFolder, setFolderColor, setFolderIcon, removeLink, saveLink, saveReadStatus, saveLinkDetails } from "@/app/actions";
import { STORAGE_KEY } from "@/lib/links";
import type { Link } from "@/types/link";

// The top bar's Sign out button uses the router.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/app/actions", () => ({
  checkAllLinks: vi.fn(async () => []),
  createFolder: vi.fn(async (name: string) => ({ id: "f1", name })),
  moveToFolder: vi.fn(async () => {}),
  renameFolder: vi.fn(async () => null),
  setFolderColor: vi.fn(async () => {}),
  setFolderIcon: vi.fn(async () => {}),
  deleteFolder: vi.fn(async () => {}),
  importLinks: vi.fn(async (links) => links),
  saveLink: vi.fn(async (link) => link),
  moveLinksToFolder: vi.fn(async () => {}),
  markLinksRead: vi.fn(async () => {}),
  removeLink: vi.fn(async () => { }),
  // Like the real action: returns the cleaned details.
  saveLinkDetails: vi.fn(async (_id: string, input: { title: string; tags: string; note: string }) => ({
    title: input.title.trim() || undefined,
    tags: input.tags.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean),
    note: input.note.trim() || undefined,
  })),
  saveReadStatus: vi.fn(async () => {}),
  removeLinks: vi.fn(async () => {}),
  restoreLinkByUrl: vi.fn(),
  restoreLinks: vi.fn(async () => []),
  restoreFolder: vi.fn(async (id: string) => ({ id, name: "Restored" })),
  deleteForever: vi.fn(async () => {}),
  emptyTrash: vi.fn(async () => {}),
  moveFolder: vi.fn(async () => null),
  setFolderPinned: vi.fn(async () => {}),
  setReadDates: vi.fn(async () => {}),
}));

// The chosen list, folder and tag live in the address. "/" is Home; most
// tests here are about the list, so they start on All links. Home's own
// tests go to "/" first.
beforeEach(() => {
  window.history.replaceState(null, "", "/?list=all");
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

// How many link cards are showing (the sidebar has list items too).
function cardCount() {
  const list = screen.queryByRole("list", { name: "Links" });
  return list ? list.children.length : 0;
}

// The list of link cards.
function cards() {
  return within(screen.getByRole("list", { name: "Links" }));
}

async function addLink(url: string, title = "", tags = "") {
  fireEvent.change(screen.getByPlaceholderText("Paste a link..."), {
    target: { value: url },
  });
  // Title and tags only appear once the link box has a link in it.
  if (title || tags) {
    fireEvent.change(screen.getByPlaceholderText("Title (optional)"), {
      target: { value: title },
    });
    fireEvent.change(screen.getByPlaceholderText("Tags, comma separated"), {
      target: { value: tags },
    });
  }
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  });
}


test("clears the tags box after saving", async () => {
  render(<LinkManager initialLinks={[]} />);

  await addLink("https://example.com", "", "react");
  // The details row hides with the empty link box, and comes back empty.
  expect(screen.queryByPlaceholderText("Tags, comma separated")).toBeNull();
  fireEvent.change(screen.getByPlaceholderText("Paste a link..."), { target: { value: "https://next.com" } });

  expect(screen.getByPlaceholderText("Tags, comma separated")).toHaveProperty("value", "");
});

test("shows title and tags only once a link is typed", () => {
  render(<LinkManager initialLinks={[]} />);

  expect(screen.queryByPlaceholderText("Title (optional)")).toBeNull();
  fireEvent.change(screen.getByPlaceholderText("Paste a link..."), { target: { value: "https://example.com" } });

  expect(screen.getByPlaceholderText("Title (optional)")).toBeDefined();
});

test("puts the save box in the top bar, next to the account", () => {
  render(<LinkManager initialLinks={[]} user={{ name: "Ada", username: "ada" }} />);

  const bar = screen.getByRole("banner");
  expect(within(bar).getByPlaceholderText("Paste a link...")).toBeDefined();
  expect(within(bar).getByRole("link", { name: "@ada" })).toBeDefined();
});



describe("Home page", () => {
  test("shows a message when there are no links", () => {
    render(<LinkManager initialLinks={[]} />);

    expect(screen.getByText("No links yet. Add your first one above.")).toBeDefined();
    // With a drawing that screen readers skip.
    expect(document.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  test("adds a link to the list", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com");

    expect(screen.getByRole("link", { name: "example.com" })).toBeDefined();
    expect(screen.queryByText("No links yet. Add your first one above.")).toBeNull();
  });

  test("ignores an empty link", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("   ");

    expect(cardCount()).toBe(0);
  });



  test("deletes a link", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://example.com");

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.queryByRole("link", { name: "example.com" })).toBeNull();
  });

  test("the link opens the full url", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com/some/page", "My favourite site");

    const link = screen.getByRole("link", { name: "My favourite site" });
    expect(link.getAttribute("href")).toBe("https://example.com/some/page");
  });

  test("shows the title when one is given", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com", "My favourite site");

    expect(screen.getByRole("link", { name: "My favourite site" })).toBeDefined();
  });


  test("does not save the same link twice", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com");
    await addLink("https://example.com");

    expect(screen.getByText("You already saved this link!")).toBeDefined();
    expect(cardCount()).toBe(1);
  });

  test("keeps the typed link after a duplicate, so it can be fixed", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com");
    await addLink("https://example.com");

    const input = screen.getByPlaceholderText("Paste a link...") as HTMLInputElement;
    expect(input.value).toBe("https://example.com");
  });

  test("hides the error when the link is changed", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://example.com");
    await addLink("https://example.com");
    expect(screen.getByRole("alert")).toBeDefined();

    fireEvent.change(screen.getByPlaceholderText("Paste a link..."), {
      target: { value: "https://example.com/other" },
    });

    expect(screen.queryByRole("alert")).toBeNull();
  });
  test("shows tags on the card", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com", "", "react, news");

    const tags = screen.getByRole("list", { name: "Tags" });
    expect(within(tags).getAllByRole("listitem").map((tag) => tag.textContent)).toEqual([
      "#react",
      "#news",
    ]);
  });

  test("shows no tag list for a link without tags", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com");

    expect(screen.queryByRole("list", { name: "Tags" })).toBeNull();
  });

  test("shows how long ago a link was saved, counted from the given time", () => {
    render(
      <LinkManager
        initialLinks={[{ id: "1", url: "https://example.com", createdAt: "2020-01-01T12:00:00.000Z" }]}
        now={new Date("2020-01-04T12:00:00.000Z")}
      />
    );

    expect(screen.getByText("3 days ago")).toBeDefined();
  });

  test("shows the links it starts with", () => {
    render(
      <LinkManager
        initialLinks={[{ id: "1", url: "https://example.com", createdAt: "2026-10-01T12:00:00.000Z" }]}
      />
    );

    expect(screen.getByRole("link", { name: "example.com" })).toBeDefined();
  });

  test("shows only links with the clicked tag", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://react.dev", "", "react");
    await addLink("https://news.ycombinator.com", "", "news");

    fireEvent.click(screen.getByRole("button", { name: "#react" }));

    expect(screen.getByRole("link", { name: "react.dev" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "news.ycombinator.com" })).toBeNull();
    expect(screen.getByText("Showing links tagged #react")).toBeDefined();
  });

  test("shows every link again after Show all", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://react.dev", "", "react");
    await addLink("https://news.ycombinator.com", "", "news");

    fireEvent.click(screen.getByRole("button", { name: "#react" }));
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));

    expect(screen.getByRole("link", { name: "news.ycombinator.com" })).toBeDefined();
    expect(screen.queryByText("Showing links tagged #react")).toBeNull();
  });


  test("shows only links that match the search", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://react.dev", "React docs");
    await addLink("https://news.ycombinator.com");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search links" }), {
      target: { value: "react" },
    });

    expect(screen.getByRole("link", { name: "React docs" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "news.ycombinator.com" })).toBeNull();
  });

  test("shows a message when nothing matches the search", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://react.dev");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search links" }), {
      target: { value: "vue" },
    });

    expect(screen.getByText("No links match your search.")).toBeDefined();
    expect(screen.queryByText("No links yet. Add your first one above.")).toBeNull();
  });

  test("searches only inside the chosen tag", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://react.dev", "", "docs");
    await addLink("https://vuejs.org", "", "docs");
    await addLink("https://reactjs.org/blog", "", "news");

    fireEvent.click(screen.getAllByRole("button", { name: "#docs" })[0]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search links" }), {
      target: { value: "react" },
    });

    expect(screen.getByRole("link", { name: "react.dev" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "vuejs.org" })).toBeNull();
    expect(screen.queryByRole("link", { name: "reactjs.org" })).toBeNull();
  });
  test("clicking the chosen tag again shows every link", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://react.dev", "", "react");
    await addLink("https://news.ycombinator.com", "", "news");

    fireEvent.click(screen.getByRole("button", { name: "#react" }));
    fireEvent.click(screen.getByRole("button", { name: "#react" }));

    expect(screen.getByRole("link", { name: "news.ycombinator.com" })).toBeDefined();
    expect(screen.queryByText("Showing links tagged #react")).toBeNull();
  });

  test("marks the chosen tag as pressed", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://react.dev", "", "react, docs");

    fireEvent.click(screen.getByRole("button", { name: "#react" }));

    expect(screen.getByRole("button", { name: "#react", pressed: true })).toBeDefined();
    expect(screen.getByRole("button", { name: "#docs", pressed: false })).toBeDefined();
  });



  test("shows the newest link first", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://first.com");
    await addLink("https://second.com");

    expect(cards().getAllByRole("link").map((link) => link.textContent)).toEqual([
      "second.com",
      "first.com",
    ]);
  });

  test("sorts links by title", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://zebra.com");
    await addLink("https://apple.com");
    await addLink("https://mango.com");

    fireEvent.change(screen.getByRole("combobox", { name: "Sort links" }), {
      target: { value: "title" },
    });

    expect(cards().getAllByRole("link").map((link) => link.textContent)).toEqual([
      "apple.com",
      "mango.com",
      "zebra.com",
    ]);
  });
});

describe("editing a link", () => {
  function editTitle(newTitle: string) {
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: newTitle },
    });
  }

  async function saveEdit() {
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "Save" })[1]);
    });
  }

  test("fills the form with the link's title, tags and note", () => {
    render(
      <LinkManager initialLinks={[{ id: "1", url: "https://react.dev", title: "React", tags: ["react", "docs"], note: "Hooks", createdAt: "2020-01-01T00:00:00.000Z" }]} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    expect(screen.getByRole("textbox", { name: "Title" })).toHaveProperty("value", "React");
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveProperty("value", "react, docs");
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveProperty("value", "Hooks");
  });

  test("changes and removes tags", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://example.com", "Example", "old, keep");

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Tags" }), { target: { value: "keep, New" } });
    await saveEdit();

    expect(screen.queryByRole("button", { name: "#old" })).toBeNull();
    expect(screen.getByRole("button", { name: "#keep" })).toBeDefined();
    expect(screen.getByRole("button", { name: "#new" })).toBeDefined();
  });

  test("adds a note that shows on the card and can be searched", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://example.com", "Example");
    await addLink("https://other.com", "Other");

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), { target: { value: "For the interview" } });
    await saveEdit();

    expect(screen.getByText("For the interview")).toBeDefined();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search links" }), { target: { value: "interview" } });

    expect(screen.getByRole("link", { name: "Example" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Other" })).toBeNull();
  });

  test("changes the title of a link", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://example.com", "Old title");

    editTitle("New title");
    await saveEdit();

    expect(screen.getByRole("link", { name: "New title" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Old title" })).toBeNull();
  });


  test("falls back to the domain when the title is cleared", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://example.com", "Old title");

    editTitle("");
    await saveEdit();

    expect(screen.getByRole("link", { name: "example.com" })).toBeDefined();
  });

  test("cancel keeps the old title", async () => {
    render(<LinkManager initialLinks={[]} />);
    await addLink("https://example.com", "Old title");

    editTitle("New title");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("link", { name: "Old title" })).toBeDefined();
  });
});

test("shows the site's favicon next to a link", async () => {
  render(<LinkManager initialLinks={[]} />);
  await addLink("https://example.com");

  const icon = document.querySelector("img");
  expect(icon?.getAttribute("src")).toBe(
    "https://www.google.com/s2/favicons?domain=example.com&sz=64"
  );
});

describe("saving to the database", () => {
  const saved = { id: "1", url: "https://example.com", title: "Old title", createdAt: "2026-10-01T12:00:00.000Z" };

  test("sends a new link to the server", async () => {
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com", "Example", "React, news");

    expect(saveLink).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://example.com", title: "Example", tags: ["react", "news"] })
    );
  });

  test("shows the title the server found", async () => {
    vi.mocked(saveLink).mockImplementationOnce(async (link) => ({ ...link, title: "Example Domain" }));
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com");

    expect(screen.getByRole("link", { name: "Example Domain" })).toBeDefined();
  });

  test("shows the server's error and does not add the link", async () => {
    vi.mocked(saveLink).mockResolvedValueOnce("You already saved this link!");
    render(<LinkManager initialLinks={[]} />);

    await addLink("https://example.com");

    expect(screen.getByRole("alert").textContent).toBe("You already saved this link!");
    expect(screen.queryByRole("link", { name: "example.com" })).toBeNull();
  });

  test("tells the server to delete a link", async () => {
    render(<LinkManager initialLinks={[saved]} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    });

    expect(removeLink).toHaveBeenCalledWith("1");
  });

  test("sends the edited details to the server", async () => {
    render(<LinkManager initialLinks={[saved]} />);

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: "New title" },
    });
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "Save" })[1]);
    });

    expect(saveLinkDetails).toHaveBeenCalledWith("1", { title: "New title", tags: "", note: "" });
  });
});

describe("typing while a link is saving", () => {
  test("keeps the next link you started typing", async () => {
    // Hold the save open, like a slow server that is still fetching the title.
    let finishSaving: (link: Link) => void = () => {};
    vi.mocked(saveLink).mockImplementationOnce(
      (link) => new Promise((resolve) => (finishSaving = () => resolve(link)))
    );
    render(<LinkManager initialLinks={[]} />);

    fireEvent.change(screen.getByPlaceholderText("Paste a link..."), { target: { value: "https://first.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.change(screen.getByPlaceholderText("Paste a link..."), { target: { value: "https://second.com" } });
    await act(async () => finishSaving({ id: "x", url: "https://first.com", createdAt: "2020-01-01T00:00:00.000Z" }));

    expect(screen.getByPlaceholderText("Paste a link...")).toHaveProperty("value", "https://second.com");
  });
});

describe("importing links saved in this browser", () => {
  const old = { id: "old", url: "https://old.com", createdAt: "2026-01-01T00:00:00.000Z" };

  test("offers to import links saved in this browser", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([old]));
    render(<LinkManager initialLinks={[]} />);

    expect(screen.getByText(/You have 1 link saved in this browser/)).toBeDefined();
  });

  test("shows nothing when there is nothing to import", () => {
    render(<LinkManager initialLinks={[]} />);

    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
  });

  test("imports the links, shows them and clears the browser's copy", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([old]));
    render(<LinkManager initialLinks={[]} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Import" }));
    });

    expect(screen.getByRole("link", { name: "old.com" })).toBeDefined();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
  });

  test("Not now hides the offer but keeps the links in the browser", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([old]));
    render(<LinkManager initialLinks={[]} />);

    fireEvent.click(screen.getByRole("button", { name: "Not now" }));

    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  });
});

describe("sidebar", () => {
  const links = [
    { id: "1", url: "https://a.com", title: "A", createdAt: "2020-01-01T00:00:00.000Z", tags: ["react"], folderId: "f1" },
    { id: "2", url: "https://b.com", title: "B", createdAt: "2020-01-01T00:00:00.000Z", readAt: "2020-01-02T00:00:00.000Z", tags: ["react", "news"] },
    { id: "3", url: "https://c.com", title: "C", createdAt: "2020-01-01T00:00:00.000Z", status: "broken" as const },
  ];
  const folders = [{ id: "f1", name: "Work" }];
  const sidebar = () => within(screen.getByRole("navigation", { name: "Your lists" }));
  const shownTitles = () => cards().getAllByRole("link").map((link) => link.textContent).filter((text) => /^[ABC]$/.test(text ?? "")).sort();

  test("counts all, unread and broken links, and the links in each folder and tag", () => {
    render(<LinkManager initialLinks={links} initialFolders={folders} />);

    expect(sidebar().getByRole("button", { name: "All links" }).textContent).toContain("3");
    expect(sidebar().getByRole("button", { name: "Unread" }).textContent).toContain("2");
    expect(sidebar().getByRole("button", { name: "Broken" }).textContent).toContain("1");
    expect(sidebar().getByRole("button", { name: "Work" }).textContent).toContain("1");
    // Tags: most used first.
    expect(within(sidebar().getByRole("list", { name: "All tags" })).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "#react2",
      "#news1",
    ]);
  });

  test("Unread and Broken filter the list, and the heading says which list it is", () => {
    render(<LinkManager initialLinks={links} initialFolders={folders} />);

    fireEvent.click(sidebar().getByRole("button", { name: "Unread" }));
    expect(screen.getByRole("heading", { level: 2, name: "Unread" })).toBeDefined();
    expect(shownTitles()).toEqual(["A", "C"]);

    fireEvent.click(sidebar().getByRole("button", { name: "Broken" }));
    expect(shownTitles()).toEqual(["C"]);
  });

  test("picking a folder leaves the smart list, and picking a list leaves the folder", () => {
    render(<LinkManager initialLinks={links} initialFolders={folders} />);

    fireEvent.click(sidebar().getByRole("button", { name: "Broken" }));
    fireEvent.click(sidebar().getByRole("button", { name: "Work" }));
    expect(shownTitles()).toEqual(["A"]);
    expect(sidebar().getByRole("button", { name: "Broken", pressed: false })).toBeDefined();

    fireEvent.click(sidebar().getByRole("button", { name: "All links" }));
    expect(shownTitles()).toEqual(["A", "B", "C"]);
    expect(sidebar().getByRole("button", { name: "Work", pressed: false })).toBeDefined();
  });

  test("a tag in the sidebar filters the list, and works together with a smart list", () => {
    render(<LinkManager initialLinks={links} initialFolders={folders} />);

    fireEvent.click(sidebar().getByRole("button", { name: "react" }));
    expect(shownTitles()).toEqual(["A", "B"]);

    fireEvent.click(sidebar().getByRole("button", { name: "Unread" }));
    expect(shownTitles()).toEqual(["A"]);
  });

  test("on phones, the Folders tab shows only the folders, and the tab bar stays", () => {
    render(<LinkManager initialLinks={links} initialFolders={folders} />);
    const bar = within(screen.getByRole("navigation", { name: "Phone menu" }));

    fireEvent.click(bar.getByRole("button", { name: "Folders" }));
    // (The sidebar's own "Folders" heading is there too, for wide screens.)
    expect(screen.getAllByRole("heading", { name: "Folders" })).toHaveLength(2);
    expect(window.location.search).toBe("?list=folders");
    const all = within(screen.getByRole("list", { name: "All folders" }));
    expect(all.getByRole("button", { name: "Work" })).toBeDefined();
    // Only folders: no lists, no tags, no links.
    expect(screen.queryByRole("list", { name: "Links" })).toBeNull();

    fireEvent.click(all.getByRole("button", { name: "Work" }));
    expect(screen.getByRole("heading", { name: "Work" })).toBeDefined();
    // A folder counts as the Folders tab, and the bar is still there.
    expect(bar.getByRole("button", { name: "Folders" }).getAttribute("aria-pressed")).toBe("true");
  });

  test("on phones, Home's More part has the other lists, the Trash and the tags", () => {
    window.history.replaceState(null, "", "/");
    render(<LinkManager initialLinks={links} initialFolders={folders} />);
    const more = within(screen.getByRole("list", { name: "More lists" }));

    expect(more.getAllByRole("button").map((row) => row.textContent?.replace(/\d|›/g, ""))).toEqual(["All links", "Broken", "Not in a folder", "Trash"]);
    fireEvent.click(more.getByRole("button", { name: /Trash/ }));
    expect(screen.getByRole("heading", { name: "Trash" })).toBeDefined();
  });

  test("the account page's + comes back with the save box open", () => {
    window.history.replaceState(null, "", "/?save=1");
    render(<LinkManager initialLinks={links} initialFolders={folders} initialSearch="save=1" />);

    expect(screen.getByRole("dialog", { name: "Save a link" })).toBeDefined();
    // And the address forgets it, so a refresh doesn't open it again.
    expect(window.location.search).toBe("");
  });

  test("puts the chosen list, folder, tag and view in the address", () => {
    render(<LinkManager initialLinks={links} initialFolders={folders} />);

    fireEvent.click(sidebar().getByRole("button", { name: "Unread" }));
    expect(window.location.search).toBe("?list=unread");

    fireEvent.click(sidebar().getByRole("button", { name: "Work" }));
    fireEvent.click(sidebar().getByRole("button", { name: "react" }));
    expect(window.location.search).toBe("?folder=f1&tag=react");

    fireEvent.click(screen.getByRole("button", { name: "List" }));
    expect(window.location.search).toBe("?folder=f1&tag=react&view=list");

    fireEvent.click(sidebar().getByRole("button", { name: "All links" }));
    expect(window.location.search).toBe("?list=all&tag=react&view=list");

    fireEvent.click(sidebar().getByRole("button", { name: "Home" }));
    expect(window.location.search).toBe("?tag=react&view=list");
  });

  test("opens on what the address chooses, and follows the back button", () => {
    window.history.replaceState(null, "", "/?list=broken");
    render(<LinkManager initialLinks={links} initialFolders={folders} />);
    expect(screen.getByRole("heading", { name: "Broken" })).toBeDefined();
    expect(shownTitles()).toEqual(["C"]);

    // Going back to a page without a choice: Home.
    act(() => {
      window.history.replaceState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByRole("heading", { name: "Recently saved" })).toBeDefined();
  });

  test("ignores an address with a folder that doesn't exist (anymore)", () => {
    window.history.replaceState(null, "", "/?folder=gone&list=nonsense");
    render(<LinkManager initialLinks={links} initialFolders={folders} />);

    // Home, the first screen.
    expect(screen.getByRole("heading", { name: "Recently saved" })).toBeDefined();
  });

  test("the heading says how many links the list is showing", () => {
    render(<LinkManager initialLinks={links} initialFolders={folders} />);
    expect(screen.getByText("3 links")).toBeDefined();

    fireEvent.click(sidebar().getByRole("button", { name: "Broken" }));
    expect(screen.getByText("1 link")).toBeDefined();
  });

  test("shows the 5 most used tags, and the rest after \"Show all\"", () => {
    const tagged = ["a", "b", "c", "d", "e", "f", "g"].map((tag, i) => ({
      id: String(i),
      url: `https://${tag}.com`,
      createdAt: "2020-01-01T00:00:00.000Z",
      // "a" is used most, "g" least.
      tags: ["a", "b", "c", "d", "e", "f", "g"].slice(0, 7 - i),
    }));
    render(<LinkManager initialLinks={tagged} />);
    const tagNames = () => within(sidebar().getByRole("list", { name: "All tags" })).getAllByRole("button").map((b) => b.textContent?.replace(/[#\d]/g, ""));
    expect(tagNames()).toEqual(["a", "b", "c", "d", "e"]);

    fireEvent.click(sidebar().getByRole("button", { name: "Show all 7 tags" }));
    expect(tagNames()).toEqual(["a", "b", "c", "d", "e", "f", "g"]);

    fireEvent.click(sidebar().getByRole("button", { name: "g" }));
    fireEvent.click(sidebar().getByRole("button", { name: "Show fewer" }));
    // The chosen tag stays in sight, even when it's not in the top 5.
    expect(tagNames()).toEqual(["a", "b", "c", "d", "e", "g"]);
  });

  test("says so when there's nothing unread", () => {
    render(<LinkManager initialLinks={[links[1]]} />);

    fireEvent.click(sidebar().getByRole("button", { name: "Unread" }));

    expect(screen.getByText("Nothing unread. You're all caught up.")).toBeDefined();
  });

  test("says so when no link is broken", () => {
    render(<LinkManager initialLinks={[links[1]]} />);

    fireEvent.click(sidebar().getByRole("button", { name: "Broken" }));

    expect(screen.getByText("No broken links. Every link still works.")).toBeDefined();
  });
});

describe("checking links", () => {
  const working = { id: "1", url: "https://working.com", createdAt: "2026-10-01T12:00:00.000Z" };
  const dead = { id: "2", url: "https://dead.com", createdAt: "2026-10-02T12:00:00.000Z" };

  test("says so when links were checked too often, and keeps the cards as they are", async () => {
    vi.mocked(checkAllLinks).mockResolvedValueOnce("You're going a bit fast. Please wait a moment and try again.");
    render(<LinkManager initialLinks={[working]} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check links" }));
    });

    expect(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("status").textContent).toBe("You're going a bit fast. Please wait a moment and try again.");
    expect(screen.getByRole("link", { name: "working.com" })).toBeDefined();
  });

  test("has no Check links button when there are no links", () => {
    render(<LinkManager initialLinks={[]} />);

    expect(screen.queryByRole("button", { name: "Check links" })).toBeNull();
  });

  test("checks the links and says how many are broken", async () => {
    vi.mocked(checkAllLinks).mockResolvedValueOnce([
      { ...working, status: "ok" },
      { ...dead, status: "broken" },
    ]);
    render(<LinkManager initialLinks={[working, dead]} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check links" }));
    });

    expect(checkAllLinks).toHaveBeenCalled();
    expect(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("status").textContent).toBe("Checked 2 links: 1 broken.");
  });

  test("says when every link works", async () => {
    vi.mocked(checkAllLinks).mockResolvedValueOnce([{ ...working, status: "ok" }]);
    render(<LinkManager initialLinks={[working]} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check links" }));
    });

    expect(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("status").textContent).toBe("Checked 1 link: all working.");
  });
});

describe("broken badge", () => {
  const base = { id: "1", url: "https://example.com", createdAt: "2026-10-01T12:00:00.000Z" };

  test("shows a Broken badge on a broken link", () => {
    render(<LinkManager initialLinks={[{ ...base, status: "broken", checkedAt: "2026-10-07T12:00:00.000Z" }]} />);

    expect(cards().getByText("Broken")).toBeDefined();
    // The snapped-chain doodle is decoration, hidden from screen readers.
    expect(cards().getByText("Broken").querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  test("shows no badge on a working link", () => {
    render(<LinkManager initialLinks={[{ ...base, status: "ok" }]} />);

    expect(cards().queryByText("Broken")).toBeNull();
  });

  test("shows no badge on a link that was never checked", () => {
    render(<LinkManager initialLinks={[base]} />);

    expect(cards().queryByText("Broken")).toBeNull();
  });
  test("offers an archived copy of a broken link", () => {
    render(<LinkManager initialLinks={[{ ...base, status: "broken" }]} />);

    const archive = screen.getByRole("link", { name: "View archived copy" });
    expect(archive.getAttribute("href")).toBe("https://web.archive.org/web/https://example.com");
  });

  test("offers no archived copy for a working link", () => {
    render(<LinkManager initialLinks={[{ ...base, status: "ok" }]} />);

    expect(screen.queryByRole("link", { name: "View archived copy" })).toBeNull();
  });



  test("says when the link was checked", () => {
    render(
      <LinkManager
        initialLinks={[{ ...base, status: "broken", checkedAt: "2020-01-01T12:00:00.000Z" }]}
        now={new Date("2020-01-03T12:00:00.000Z")}
      />
    );

    expect(cards().getByText("Broken").getAttribute("title")).toBe("Checked 2 days ago");
  });
});

describe("read and unread", () => {
  const unread = { id: "1", url: "https://example.com", createdAt: "2026-10-01T12:00:00.000Z" };

  test("marks a link as read", async () => {
    render(<LinkManager initialLinks={[unread]} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark read" }));
    });

    expect(screen.getByRole("button", { name: "Mark unread" })).toBeDefined();
    expect(saveReadStatus).toHaveBeenCalledWith("1", true);
    // A "Read" label with a hand-drawn tick that screen readers skip.
    expect(screen.getByText("Read").querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  test("marks a read link as unread again", async () => {
    render(<LinkManager initialLinks={[{ ...unread, readAt: "2026-10-08T09:00:00.000Z" }]} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark unread" }));
    });

    expect(screen.getByRole("button", { name: "Mark read" })).toBeDefined();
    expect(saveReadStatus).toHaveBeenCalledWith("1", false);
  });
});

describe("rediscover", () => {
  // Rediscover is on Home.
  beforeEach(() => window.history.replaceState(null, "", "/"));
  const now = new Date("2026-10-20T12:00:00.000Z");
  const old = { id: "1", url: "https://old.com", title: "Old article", createdAt: "2026-09-29T12:00:00.000Z" };
  const recent = { id: "2", url: "https://recent.com", createdAt: "2026-10-19T12:00:00.000Z" };

  test("brings back an old unread link", () => {
    render(<LinkManager initialLinks={[old, recent]} now={now} />);

    const section = screen.getByRole("region", { name: /^Rediscover/ });
    expect(within(section).getByRole("link", { name: "Old article" })).toBeDefined();
    expect(within(section).getByText("old.com · saved 3 weeks ago")).toBeDefined();
    expect(within(section).queryByRole("link", { name: "recent.com" })).toBeNull();
  });

  test("asks \"Remember this one?\" next to a drawing that screen readers skip", () => {
    render(<LinkManager initialLinks={[old]} now={now} />);

    const section = screen.getByRole("region", { name: /^Rediscover/ });
    expect(within(section).getByText(/Remember this one\?/)).toBeDefined();
    expect(section.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    // With only one link, there's no other to show.
    expect(within(section).queryByRole("button", { name: "Show another" })).toBeNull();
  });

  test("shows one link at a time, and \"Show another\" flips through them", () => {
    const older = { id: "3", url: "https://older.com", title: "Older article", createdAt: "2026-09-01T12:00:00.000Z" };
    render(<LinkManager initialLinks={[old, older]} now={now} />);

    const section = screen.getByRole("region", { name: /^Rediscover/ });
    // The oldest comes first.
    expect(within(section).getByRole("link", { name: "Older article" })).toBeDefined();
    expect(within(section).queryByRole("link", { name: "Old article" })).toBeNull();

    fireEvent.click(within(section).getByRole("button", { name: "Show another" }));
    expect(within(section).getByRole("link", { name: "Old article" })).toBeDefined();

    // And back round to the first.
    fireEvent.click(within(section).getByRole("button", { name: "Show another" }));
    expect(within(section).getByRole("link", { name: "Older article" })).toBeDefined();
  });

  test("is hidden when there is nothing to rediscover", () => {
    render(<LinkManager initialLinks={[recent]} now={now} />);

    expect(screen.queryByRole("region", { name: /^Rediscover/ })).toBeNull();
  });

  test("lets go of a link once it is marked as read", async () => {
    render(<LinkManager initialLinks={[old]} now={now} />);

    // On Home, a link's details open from its row in Recently saved.
    fireEvent.click(within(screen.getByRole("list", { name: "Recently saved" })).getByRole("listitem"));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("complementary")).getByRole("button", { name: "Mark read" }));
    });

    expect(screen.queryByRole("region", { name: /^Rediscover/ })).toBeNull();
  });
});

describe("folders", () => {
  function createFolderNamed(name: string) {
    fireEvent.click(screen.getByRole("button", { name: "+ New folder" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Folder name" }), {
      target: { value: name },
    });
    return act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create" }));
    });
  }

  test("shows the folders it starts with", () => {
    render(<LinkManager initialLinks={[]} initialFolders={[{ id: "f1", name: "Work" }]} />);

    const list = screen.getByRole("list", { name: "Folders" });
    expect(within(list).getByText("Work")).toBeDefined();
  });

  test("creates a new folder", async () => {
    render(<LinkManager initialLinks={[]} />);

    await createFolderNamed("Recipes");

    expect(createFolder).toHaveBeenCalledWith("Recipes", null);
    expect(within(screen.getByRole("list", { name: "Folders" })).getByText("Recipes")).toBeDefined();
    expect(screen.queryByRole("textbox", { name: "Folder name" })).toBeNull();
  });

  test("shows the server's error and keeps the form open", async () => {
    vi.mocked(createFolder).mockResolvedValueOnce('You already have a folder called "Work".');
    render(<LinkManager initialLinks={[]} initialFolders={[{ id: "f1", name: "Work" }]} />);

    await createFolderNamed("Work");

    expect(screen.getByRole("alert").textContent).toBe('You already have a folder called "Work".');
    expect(screen.getByRole("textbox", { name: "Folder name" })).toBeDefined();
  });

  test("Cancel closes the form without creating anything", () => {
    render(<LinkManager initialLinks={[]} />);

    fireEvent.click(screen.getByRole("button", { name: "+ New folder" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("textbox", { name: "Folder name" })).toBeNull();
    expect(createFolder).not.toHaveBeenCalled();
  });
});

describe("saving straight into a folder", () => {
  const folders = [{ id: "f1", name: "Recipes" }, { id: "f2", name: "Work" }];
  const typeLink = (url: string) =>
    fireEvent.change(screen.getByPlaceholderText("Paste a link..."), { target: { value: url } });
  const folderMenu = () => screen.getByRole("combobox", { name: "Save to folder" });

  test("picks a folder in the save box, and the link is saved into it", async () => {
    render(<LinkManager initialLinks={[]} initialFolders={folders} />);
    typeLink("https://example.com/soup");

    fireEvent.change(folderMenu(), { target: { value: "f2" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });

    expect(saveLink).toHaveBeenCalledWith(expect.objectContaining({ url: "https://example.com/soup", folderId: "f2" }));
    expect(cards().getByText("Work")).toBeDefined();
  });

  test("starts on the folder being looked at", () => {
    render(<LinkManager initialLinks={[]} initialFolders={folders} />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("button", { name: "Recipes" }));
    typeLink("https://example.com/soup");

    expect(folderMenu()).toHaveProperty("value", "f1");
  });

  test("makes a new folder from the menu, and picks it", async () => {
    vi.mocked(createFolder).mockResolvedValueOnce({ id: "f3", name: "Travel" });
    render(<LinkManager initialLinks={[]} initialFolders={folders} />);
    typeLink("https://example.com/trip");

    fireEvent.change(folderMenu(), { target: { value: "new-folder" } });
    const nameBox = screen.getByRole("textbox", { name: "New folder name" });
    expect(document.activeElement).toBe(nameBox);
    fireEvent.change(nameBox, { target: { value: "Travel" } });
    await act(async () => {
      // Enter makes the folder; it doesn't save the link yet.
      fireEvent.keyDown(nameBox, { key: "Enter" });
    });

    expect(createFolder).toHaveBeenCalledWith("Travel", null);
    expect(saveLink).not.toHaveBeenCalled();
    expect(folderMenu()).toHaveProperty("value", "f3");
    // The new folder is in the sidebar too.
    expect(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("button", { name: "Travel" })).toBeDefined();
  });

  test("shows why a new folder couldn't be made, and Cancel goes back to the menu", async () => {
    vi.mocked(createFolder).mockResolvedValueOnce('You already have a folder called "Work".');
    render(<LinkManager initialLinks={[]} initialFolders={folders} />);
    typeLink("https://example.com/trip");

    fireEvent.change(folderMenu(), { target: { value: "new-folder" } });
    fireEvent.change(screen.getByRole("textbox", { name: "New folder name" }), { target: { value: "work" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create" }));
    });
    expect(screen.getByRole("alert").textContent).toBe('You already have a folder called "Work".');

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(folderMenu()).toHaveProperty("value", "");
  });
});

describe("moving links into folders", () => {
  const link = { id: "1", url: "https://example.com/page", createdAt: "2026-10-01T12:00:00.000Z" };
  const work = { id: "f1", name: "Work", color: "green" as const };
  const openDetails = () => fireEvent.click(cards().getByRole("button", { name: "Details" }));

  test("cards have no folder menu: moving happens in the details panel", () => {
    render(<LinkManager initialLinks={[link]} initialFolders={[work]} />);

    expect(cards().queryByRole("combobox", { name: "Folder" })).toBeNull();
  });

  test("moves a link into a folder, and the card then names it", async () => {
    render(<LinkManager initialLinks={[link]} initialFolders={[work]} />);
    expect(cards().queryByText("Work")).toBeNull();

    openDetails();
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox", { name: "Folder" }), { target: { value: "f1" } });
    });

    expect(moveToFolder).toHaveBeenCalledWith("1", "f1");
    expect(cards().getByText("Work")).toBeDefined();
  });

  test("takes a link out of its folder", async () => {
    render(<LinkManager initialLinks={[{ ...link, folderId: "f1" }]} initialFolders={[work]} />);

    openDetails();
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox", { name: "Folder" }), { target: { value: "" } });
    });

    expect(moveToFolder).toHaveBeenCalledWith("1", null);
    expect(cards().queryByText("Work")).toBeNull();
  });
});

describe("calmer cards", () => {
  const link = {
    id: "1",
    url: "https://www.example.com/a/long/path?with=query",
    title: "A page",
    createdAt: "2026-10-01T12:00:00.000Z",
    folderId: "f1",
  };
  const folders = [{ id: "f1", name: "Reading" }];

  test("show the site's name, not the full address, and the link's folder", () => {
    render(<LinkManager initialLinks={[link]} initialFolders={folders} />);

    expect(cards().getByText("example.com")).toBeDefined();
    expect(cards().queryByText(link.url)).toBeNull();
    expect(cards().getByText("Reading")).toBeDefined();
  });

  test("put Mark read and Details first, then Edit and Delete", () => {
    render(<LinkManager initialLinks={[link]} initialFolders={folders} />);

    const names = cards().getAllByRole("button").map((button) => button.textContent);
    expect(names).toEqual(["Mark read", "Details", "Edit", "Delete"]);
  });
});

describe("showing one folder", () => {
  const work = { id: "f1", name: "Work" };
  const recipes = { id: "f2", name: "Recipes" };
  const github = { id: "1", url: "https://github.com", createdAt: "2026-10-01T12:00:00.000Z", folderId: "f1" };
  const react = { id: "2", url: "https://react.dev", createdAt: "2026-10-02T12:00:00.000Z" };

  test("shows only the links in the clicked folder", () => {
    render(<LinkManager initialLinks={[github, react]} initialFolders={[work]} />);

    fireEvent.click(screen.getByRole("button", { name: "Work" }));

    expect(screen.getByRole("link", { name: "github.com" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "react.dev" })).toBeNull();
    expect(screen.getByRole("button", { name: "Work", pressed: true })).toBeDefined();
  });

  test("All links shows every link again", () => {
    render(<LinkManager initialLinks={[github, react]} initialFolders={[work]} />);

    fireEvent.click(screen.getByRole("button", { name: "Work" }));
    fireEvent.click(screen.getByRole("button", { name: "All links" }));

    expect(screen.getByRole("link", { name: "react.dev" })).toBeDefined();
    expect(screen.getByRole("button", { name: "All links", pressed: true })).toBeDefined();
  });

  test("clicking the chosen folder again goes back Home", () => {
    render(<LinkManager initialLinks={[github, react]} initialFolders={[work]} />);

    fireEvent.click(screen.getByRole("button", { name: "Work" }));
    fireEvent.click(screen.getByRole("button", { name: "Work" }));

    expect(within(screen.getByRole("list", { name: "Recently saved" })).getByRole("link", { name: "react.dev" })).toBeDefined();
  });

  test("says when a folder is empty", () => {
    render(<LinkManager initialLinks={[github, react]} initialFolders={[work, recipes]} />);

    fireEvent.click(screen.getByRole("button", { name: "Recipes" }));

    expect(screen.getByText("No links in this folder yet.")).toBeDefined();
  });
});

describe("editing folders", () => {
  const work = { id: "f1", name: "Work" };
  const github = { id: "1", url: "https://github.com", createdAt: "2026-10-01T12:00:00.000Z", folderId: "f1" };

  function openWork() {
    render(<LinkManager initialLinks={[github]} initialFolders={[work]} />);
    fireEvent.click(screen.getByRole("button", { name: "Work" }));
  }
  const edit = () => fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));

  test("only offers editing when a folder is selected", () => {
    render(<LinkManager initialLinks={[github]} initialFolders={[work]} />);

    expect(screen.queryByRole("button", { name: "Edit folder" })).toBeNull();
  });

  test("keeps the folder's settings out of sight until Edit folder is clicked", () => {
    openWork();
    const pencil = screen.getByRole("button", { name: "Edit folder" });

    expect(pencil.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: "Folder icon" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete folder" })).toBeNull();

    edit();
    expect(pencil.getAttribute("aria-expanded")).toBe("true");
    const panel = screen.getByRole("region", { name: "Edit folder" });
    expect(within(panel).getByRole("group", { name: "Folder icon" })).toBeDefined();
    expect(within(panel).getByRole("group", { name: "Folder colour" })).toBeDefined();
    // Focus moves into the panel.
    expect(document.activeElement).toBe(within(panel).getByRole("heading", { name: "Edit folder" }));
  });

  test("Done and Esc close the panel, and focus goes back to the pencil", () => {
    openWork();
    const pencil = screen.getByRole("button", { name: "Edit folder" });

    edit();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("region", { name: "Edit folder" })).toBeNull();
    expect(document.activeElement).toBe(pencil);

    edit();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Edit folder" })).toBeNull();
    expect(document.activeElement).toBe(pencil);
  });

  test("renames the selected folder", async () => {
    openWork();
    edit();

    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "Job" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    });

    expect(renameFolder).toHaveBeenCalledWith("f1", "Job");
    expect(screen.getByRole("button", { name: "Job" })).toBeDefined();
  });

  test("shows the server's error when renaming fails", async () => {
    vi.mocked(renameFolder).mockResolvedValueOnce('You already have a folder called "Recipes".');
    openWork();
    edit();

    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "recipes" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    });

    expect(screen.getByRole("alert").textContent).toBe('You already have a folder called "Recipes".');
  });

  test("deletes the folder without asking, keeps its links, and Undo puts them back", async () => {
    openWork();
    edit();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));
    });

    expect(deleteFolder).toHaveBeenCalledWith("f1");
    expect(screen.queryByRole("button", { name: "Work" })).toBeNull();
    // Back on Home, where the link is still there.
    expect(within(screen.getByRole("list", { name: "Recently saved" })).getByRole("link", { name: "github.com" })).toBeDefined();
    expect(screen.getByText('"Work" moved to the Trash')).toBeDefined();

    vi.mocked(restoreFolder).mockResolvedValueOnce({ id: "f1", name: "Work" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });

    expect(restoreFolder).toHaveBeenCalledWith("f1");
    fireEvent.click(screen.getByRole("button", { name: "Work" }));
    expect(cards().getByRole("link", { name: "github.com" })).toBeDefined();
  });
});

describe("Trash and Undo", () => {
  const a = { id: "5f0c6c1e-1b1a-4c3e-9a7e-00000000000a", url: "https://a.com", title: "A", createdAt: "2026-10-01T12:00:00.000Z" };
  const b = { id: "5f0c6c1e-1b1a-4c3e-9a7e-00000000000b", url: "https://b.com", title: "B", createdAt: "2026-10-02T12:00:00.000Z", folderId: "f1" };
  const work = { id: "f1", name: "Work" };
  const now = new Date("2026-10-20T12:00:00.000Z");
  const trashedLink = { id: "5f0c6c1e-1b1a-4c3e-9a7e-00000000000c", url: "https://c.com", title: "C", createdAt: "2026-09-01T12:00:00.000Z", deletedAt: "2026-10-17T12:00:00.000Z" };
  const trashedFolder = { id: "f9", name: "Old", deletedAt: "2026-10-19T12:00:00.000Z" };
  const openTrash = () => fireEvent.click(screen.getByRole("button", { name: "Trash" }));

  test("deleting a link puts it in the Trash, and Undo brings it back", async () => {
    render(<LinkManager initialLinks={[a]} />);

    await act(async () => {
      fireEvent.click(cards().getByRole("button", { name: "Delete" }));
    });
    expect(removeLink).toHaveBeenCalledWith(a.id);
    expect(cardCount()).toBe(0);
    expect(screen.getByText("Link moved to the Trash")).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(restoreLinks).toHaveBeenCalledWith([a.id]);
    expect(cards().getByRole("link", { name: "A" })).toBeDefined();
    expect(screen.queryByText("Link moved to the Trash")).toBeNull();
  });

  test("the Trash lists deleted things, newest first, with the days they have left", () => {
    render(<LinkManager initialLinks={[a]} initialTrash={{ links: [trashedLink], folders: [trashedFolder] }} now={now} />);

    openTrash();

    expect(screen.getByRole("heading", { name: "Trash" })).toBeDefined();
    const rows = within(screen.getByRole("list", { name: "In the Trash" })).getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector("p")?.textContent)).toEqual(["Folder: Old", "C"]);
    expect(rows[0].textContent).toContain("29 days left");
    expect(rows[1].textContent).toContain("27 days left");
  });

  test("Restore puts a link back; its folder, if that's in the Trash too, isn't", async () => {
    const inOld = { ...trashedLink, folderId: "f9" };
    render(<LinkManager initialLinks={[]} initialTrash={{ links: [inOld], folders: [trashedFolder] }} now={now} />);
    openTrash();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Restore C" }));
    });

    expect(restoreLinks).toHaveBeenCalledWith([inOld.id]);
    fireEvent.click(screen.getByRole("button", { name: "All links" }));
    expect(cards().getByRole("link", { name: "C" })).toBeDefined();
    expect(cards().queryByText("Old")).toBeNull();
  });

  test("a folder restored under a new name says so", async () => {
    vi.mocked(restoreFolder).mockResolvedValueOnce({ id: "f9", name: "Old (2)" });
    render(<LinkManager initialLinks={[]} initialFolders={[{ id: "f2", name: "Old" }]} initialTrash={{ links: [], folders: [trashedFolder] }} now={now} />);
    openTrash();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Restore Old" }));
    });

    expect(screen.getByText('Restored as "Old (2)"')).toBeDefined();
    expect(screen.getByRole("button", { name: "Old (2)" })).toBeDefined();
  });

  test("a refused restore stays in the Trash and says why", async () => {
    vi.mocked(restoreLinks).mockResolvedValueOnce("You've reached the limit of 10,000 links.");
    render(<LinkManager initialLinks={[]} initialTrash={{ links: [trashedLink], folders: [] }} now={now} />);
    openTrash();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Restore C" }));
    });

    expect(screen.getByText("You've reached the limit of 10,000 links.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Restore C" })).toBeDefined();
  });

  test("Delete forever and Empty trash ask first", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true).mockReturnValueOnce(true);
    render(<LinkManager initialLinks={[]} initialTrash={{ links: [trashedLink], folders: [trashedFolder] }} now={now} />);
    openTrash();

    fireEvent.click(screen.getByRole("button", { name: "Delete C forever" }));
    expect(deleteForever).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete C forever" }));
    });
    expect(deleteForever).toHaveBeenCalledWith([trashedLink.id], []);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Empty trash" }));
    });
    expect(confirm).toHaveBeenCalledTimes(3);
    expect(emptyTrash).toHaveBeenCalled();
    expect(screen.getByText("Nothing in the Trash.")).toBeDefined();
  });

  test("saving a link that's in the Trash offers to restore it instead", async () => {
    render(<LinkManager initialLinks={[]} initialTrash={{ links: [trashedLink], folders: [] }} />);

    await addLink("https://c.com");
    expect(saveLink).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Restore it" }));
    });

    expect(restoreLinks).toHaveBeenCalledWith([trashedLink.id]);
    expect(cards().getByRole("link", { name: "C" })).toBeDefined();
  });

  test("Undo after a move puts each link back in its own folder", async () => {
    render(<LinkManager initialLinks={[a, b]} initialFolders={[work, { id: "f2", name: "Home" }]} />);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(cards().getByRole("checkbox", { name: "Select A" }));
    fireEvent.click(cards().getByRole("checkbox", { name: "Select B" }));
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox", { name: "Move selected links to folder" }), { target: { value: "f2" } });
    });
    expect(screen.getByText("2 links moved to Home")).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(moveLinksToFolder).toHaveBeenCalledWith([a.id], null);
    expect(moveLinksToFolder).toHaveBeenCalledWith([b.id], "f1");
  });

  test("Undo after marking read puts back each link's own read date", async () => {
    const read = { ...a, readAt: "2026-10-05T12:00:00.000Z" };
    render(<LinkManager initialLinks={[read, b]} />);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(cards().getByRole("checkbox", { name: "Select A" }));
    fireEvent.click(cards().getByRole("checkbox", { name: "Select B" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark read" }));
    });
    expect(screen.getByText("2 links marked as read")).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(setReadDates).toHaveBeenCalledWith([
      { id: a.id, readAt: "2026-10-05T12:00:00.000Z" },
      { id: b.id, readAt: null },
    ]);
  });

  test("Select mode deletes many links at once", async () => {
    render(<LinkManager initialLinks={[a, b]} />);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(cards().getByRole("checkbox", { name: "Select A" }));
    fireEvent.click(cards().getByRole("checkbox", { name: "Select B" }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("toolbar", { name: "Selected links" })).getByRole("button", { name: "Delete" }));
    });

    expect(removeLinks).toHaveBeenCalledWith([a.id, b.id]);
    expect(screen.getByText("2 links moved to the Trash")).toBeDefined();
    expect(screen.getByRole("button", { name: "Trash" }).textContent).toContain("2");
  });

  test("the message goes away after a few seconds, but waits while the mouse is over it", async () => {
    vi.useFakeTimers();
    render(<LinkManager initialLinks={[a, b]} />);
    await act(async () => {
      fireEvent.click(cards().getAllByRole("button", { name: "Delete" })[0]);
    });
    const message = screen.getByText("Link moved to the Trash").parentElement!;

    fireEvent.mouseEnter(message);
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByText("Link moved to the Trash")).toBeDefined();

    fireEvent.mouseLeave(message);
    act(() => vi.advanceTimersByTime(6_000));
    expect(screen.queryByText("Link moved to the Trash")).toBeNull();
    vi.useRealTimers();
  });
});

describe("paste button", () => {
  function fakeClipboard(readText: () => Promise<string>) {
    Object.defineProperty(navigator, "clipboard", { value: { readText }, configurable: true });
  }

  afterEach(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  });

  async function clickPaste() {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Paste" }));
    });
  }

  test("is hidden when the browser can't read the clipboard", () => {
    render(<LinkManager initialLinks={[]} />);

    expect(screen.queryByRole("button", { name: "Paste" })).toBeNull();
  });

  test("fills in the link from the clipboard", async () => {
    fakeClipboard(async () => "Look at this https://example.com/pasted");
    render(<LinkManager initialLinks={[]} />);

    await clickPaste();

    expect(screen.getByPlaceholderText("Paste a link...")).toHaveProperty("value", "https://example.com/pasted");
    expect(saveLink).not.toHaveBeenCalled();
  });

  test("says so when the clipboard has no link", async () => {
    fakeClipboard(async () => "just some words");
    render(<LinkManager initialLinks={[]} />);

    await clickPaste();

    expect(screen.getByRole("alert").textContent).toBe("There's no link on your clipboard.");
    expect(screen.getByPlaceholderText("Paste a link...")).toHaveProperty("value", "");
  });

  test("explains when the browser says no", async () => {
    fakeClipboard(async () => {
      throw new DOMException("Denied", "NotAllowedError");
    });
    render(<LinkManager initialLinks={[]} />);

    await clickPaste();

    expect(screen.getByRole("alert").textContent).toMatch(/can't read your clipboard/);
  });
});


describe("folder colours", () => {
  const work = { id: "f1", name: "Work", color: "green" as const };

  function dotOf(name: string) {
    return screen.getByRole("button", { name }).querySelector("span");
  }

  test("each folder pill shows its colour, and gray when it has none", () => {
    render(<LinkManager initialLinks={[]} initialFolders={[work, { id: "f2", name: "Old" }]} />);

    expect(dotOf("Work")?.className).toContain("bg-folder-green");
    expect(dotOf("Old")?.className).toContain("bg-folder-gray");
  });

  test("picking a colour changes the pill at once and saves it", async () => {
    render(<LinkManager initialLinks={[]} initialFolders={[work]} />);
    fireEvent.click(screen.getByRole("button", { name: "Work" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));
    const colours = screen.getByRole("group", { name: "Folder colour" });

    expect(within(colours).getByRole("button", { name: "Green", pressed: true })).toBeDefined();
    await act(async () => {
      fireEvent.click(within(colours).getByRole("button", { name: "Purple" }));
    });

    expect(setFolderColor).toHaveBeenCalledWith("f1", "purple");
    expect(dotOf("Work")?.className).toContain("bg-folder-purple");
    expect(within(colours).getByRole("button", { name: "Purple", pressed: true })).toBeDefined();
  });
});

describe("folder icons", () => {
  const work = { id: "f1", name: "Work", color: "blue" as const };

  test("picking an icon draws it on the pill in the folder's colour, and Dot takes it away", async () => {
    render(<LinkManager initialLinks={[]} initialFolders={[work]} />);
    fireEvent.click(screen.getByRole("button", { name: "Work" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));
    const icons = screen.getByRole("group", { name: "Folder icon" });

    expect(within(icons).getByRole("button", { name: "Dot", pressed: true })).toBeDefined();
    await act(async () => {
      fireEvent.click(within(icons).getByRole("button", { name: "Coffee icon" }));
    });

    expect(setFolderIcon).toHaveBeenCalledWith("f1", "coffee");
    const pill = screen.getByRole("button", { name: "Work" });
    expect(pill.querySelector("svg")?.getAttribute("class")).toContain("text-folder-blue");

    await act(async () => {
      fireEvent.click(within(icons).getByRole("button", { name: "Dot" }));
    });

    expect(setFolderIcon).toHaveBeenLastCalledWith("f1", null);
    expect(screen.getByRole("button", { name: "Work" }).querySelector("svg")).toBeNull();
  });
});


describe("views", () => {
  const links = [
    { id: "1", url: "https://react.dev", title: "React", tags: ["react"], note: "Hooks", createdAt: "2020-01-01T00:00:00.000Z" },
    { id: "2", url: "https://nextjs.org", title: "Next", createdAt: "2020-01-02T00:00:00.000Z", status: "broken" as const },
  ];
  const views = () => within(screen.getByRole("group", { name: "View" }));

  test("starts with cards, and List shows one compact row per link", () => {
    render(<LinkManager initialLinks={links} />);
    expect(views().getByRole("button", { name: "Cards", pressed: true })).toBeDefined();
    expect(screen.getByText("Hooks")).toBeDefined();

    fireEvent.click(views().getByRole("button", { name: "List" }));

    expect(views().getByRole("button", { name: "List", pressed: true })).toBeDefined();
    expect(cardCount()).toBe(2);
    // Rows keep the title, the badges, the tags and the actions, but not the note.
    expect(cards().getByRole("link", { name: "React" })).toBeDefined();
    expect(cards().getByText("Broken")).toBeDefined();
    expect(cards().getByRole("button", { name: "#react" })).toBeDefined();
    expect(cards().getAllByRole("button", { name: "Mark read" })).toHaveLength(2);
    expect(screen.queryByText("Hooks")).toBeNull();
  });

  test("Edit works in a row too", async () => {
    render(<LinkManager initialLinks={links} />);
    fireEvent.click(views().getByRole("button", { name: "List" }));

    fireEvent.click(cards().getAllByRole("button", { name: "Edit" })[0]);
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: "React docs" } });
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "Save" }).at(-1)!);
    });

    expect(cards().getByRole("link", { name: "React docs" })).toBeDefined();
  });

  test("remembers the view on this device", () => {
    const first = render(<LinkManager initialLinks={links} />);
    fireEvent.click(views().getByRole("button", { name: "List" }));
    first.unmount();

    render(<LinkManager initialLinks={links} />);

    expect(views().getByRole("button", { name: "List", pressed: true })).toBeDefined();
  });
});


describe("details panel", () => {
  const link = {
    id: "1",
    url: "https://react.dev/learn",
    title: "React",
    tags: ["react", "docs"],
    note: "For the interview",
    createdAt: "2020-01-01T00:00:00.000Z",
    checkedAt: "2020-02-01T12:00:00.000Z",
    status: "ok" as const,
    folderId: "f1",
  };
  const folders = [{ id: "f1", name: "Work" }, { id: "f2", name: "Reading" }];
  const panel = () => within(screen.getByRole("complementary", { name: "React" }));

  function open() {
    render(<LinkManager initialLinks={[link]} initialFolders={folders} />);
    fireEvent.click(cards().getByRole("button", { name: "Details" }));
  }

  test("shows everything about the link, and moves focus into it", () => {
    open();

    expect(panel().getByRole("link", { name: "https://react.dev/learn" })).toBeDefined();
    expect(panel().getByText("For the interview")).toBeDefined();
    expect(panel().getByText("Not yet")).toBeDefined();
    expect(panel().getByText(/February 1, 2020: working/)).toBeDefined();
    expect(panel().getByRole("combobox", { name: "Folder" })).toHaveProperty("value", "f1");
    expect(panel().getByRole("button", { name: "#docs" })).toBeDefined();
    expect(document.activeElement?.textContent).toBe("React");
  });

  test("changes the folder, the read status and the details from the panel", async () => {
    open();

    await act(async () => {
      fireEvent.change(panel().getByRole("combobox", { name: "Folder" }), { target: { value: "f2" } });
    });
    expect(moveToFolder).toHaveBeenCalledWith("1", "f2");

    await act(async () => {
      fireEvent.click(panel().getByRole("button", { name: "Mark read" }));
    });
    expect(panel().getByRole("button", { name: "Mark unread" })).toBeDefined();

    fireEvent.click(panel().getByRole("button", { name: "Edit" }));
    fireEvent.change(panel().getByRole("textbox", { name: "Note" }), { target: { value: "Read before Friday" } });
    await act(async () => {
      fireEvent.click(panel().getByRole("button", { name: "Save" }));
    });
    expect(saveLinkDetails).toHaveBeenCalledWith("1", { title: "React", tags: "react, docs", note: "Read before Friday" });
    expect(panel().getByText("Read before Friday")).toBeDefined();
  });

  test("closes with the Close button or Esc", () => {
    open();
    fireEvent.click(panel().getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("complementary", { name: "React" })).toBeNull();

    fireEvent.click(cards().getByRole("button", { name: "Details" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("complementary", { name: "React" })).toBeNull();
  });

  test("deleting from the panel removes the link and closes the panel", async () => {
    open();

    await act(async () => {
      fireEvent.click(panel().getByRole("button", { name: "Delete" }));
    });

    expect(removeLink).toHaveBeenCalledWith("1");
    expect(screen.queryByRole("complementary", { name: "React" })).toBeNull();
    expect(cardCount()).toBe(0);
  });
});

describe("filling a folder like a playlist", () => {
  const recipes = { id: "f1", name: "Recipes" };
  const soup = { id: "5f0c6c1e-1b1a-4c3e-9a7e-000000000001", url: "https://soup.com", title: "Soup", createdAt: "2026-10-01T12:00:00.000Z" };
  const bread = { id: "5f0c6c1e-1b1a-4c3e-9a7e-000000000002", url: "https://bread.com", title: "Bread", createdAt: "2026-10-02T12:00:00.000Z" };
  const news = { id: "5f0c6c1e-1b1a-4c3e-9a7e-000000000003", url: "https://news.com", title: "News", createdAt: "2026-10-03T12:00:00.000Z" };

  function openRecipes() {
    render(<LinkManager initialLinks={[soup, bread, news]} initialFolders={[recipes]} />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("button", { name: "Recipes" }));
  }

  test("an empty folder offers to add links; ticked links move in, all at once", async () => {
    openRecipes();
    expect(screen.getByText("No links in this folder yet.")).toBeDefined();

    fireEvent.click(screen.getAllByRole("button", { name: /Add links/ })[1]);
    const sheet = screen.getByRole("dialog", { name: "Add links to Recipes" });
    expect(within(sheet).getByRole("button", { name: "Add links" }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(within(sheet).getByRole("checkbox", { name: /Soup/ }));
    fireEvent.click(within(sheet).getByRole("checkbox", { name: /Bread/ }));
    await act(async () => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Add 2 links" }));
    });

    expect(moveLinksToFolder).toHaveBeenCalledWith([soup.id, bread.id], "f1");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cards().getByRole("link", { name: "Soup" })).toBeDefined();
    expect(cards().getByRole("link", { name: "Bread" })).toBeDefined();
    expect(cards().queryByRole("link", { name: "News" })).toBeNull();
  });

  test("the picker's search narrows the list, and links already in the folder aren't offered", () => {
    render(<LinkManager initialLinks={[{ ...soup, folderId: "f1" }, bread, news]} initialFolders={[recipes]} />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("button", { name: "Recipes" }));

    fireEvent.click(screen.getByRole("button", { name: /Add links/ }));
    const sheet = screen.getByRole("dialog", { name: "Add links to Recipes" });
    expect(within(sheet).queryByRole("checkbox", { name: /Soup/ })).toBeNull();

    fireEvent.change(within(sheet).getByRole("searchbox", { name: "Search your links" }), { target: { value: "bre" } });
    expect(within(sheet).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(sheet).getByRole("checkbox", { name: /Bread/ })).toBeDefined();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("select mode", () => {
  const work = { id: "f1", name: "Work" };
  const a = { id: "5f0c6c1e-1b1a-4c3e-9a7e-00000000000a", url: "https://a.com", title: "A", createdAt: "2026-10-01T12:00:00.000Z" };
  const b = { id: "5f0c6c1e-1b1a-4c3e-9a7e-00000000000b", url: "https://b.com", title: "B", createdAt: "2026-10-02T12:00:00.000Z" };

  test("ticks links, moves them to a folder together, and leaves select mode", async () => {
    render(<LinkManager initialLinks={[a, b]} initialFolders={[work]} />);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    const bar = screen.getByRole("toolbar", { name: "Selected links" });
    expect(within(bar).getByText("Tick links to select them")).toBeDefined();

    fireEvent.click(cards().getByRole("checkbox", { name: "Select A" }));
    fireEvent.click(cards().getByRole("checkbox", { name: "Select B" }));
    expect(within(bar).getByText("2 selected")).toBeDefined();
    await act(async () => {
      fireEvent.change(within(bar).getByRole("combobox", { name: "Move selected links to folder" }), { target: { value: "f1" } });
    });

    expect(moveLinksToFolder).toHaveBeenCalledWith([a.id, b.id], "f1");
    expect(screen.queryByRole("toolbar", { name: "Selected links" })).toBeNull();
    expect(cards().getAllByText("Work")).toHaveLength(2);
  });

  test("marks the selected links read at once; tapping a card ticks it", async () => {
    render(<LinkManager initialLinks={[a, b]} />);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    // A tap on the card itself, not its title, ticks it.
    fireEvent.click(cards().getAllByRole("listitem")[0]);
    await act(async () => {
      fireEvent.click(within(screen.getByRole("toolbar", { name: "Selected links" })).getByRole("button", { name: "Mark read" }));
    });

    expect(markLinksRead).toHaveBeenCalledWith([b.id], true);
    expect(cards().getAllByText("Read")).toHaveLength(1);
  });

  test("with nothing ticked, it offers Select all instead of greyed-out actions", () => {
    render(<LinkManager initialLinks={[a, b]} />);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    const bar = within(screen.getByRole("toolbar", { name: "Selected links" }));

    expect(bar.queryByRole("button", { name: "Delete" })).toBeNull();
    fireEvent.click(bar.getByRole("button", { name: "Select all" }));

    expect(bar.getByText("2 selected")).toBeDefined();
    expect(bar.getByRole("button", { name: "Delete" })).toBeDefined();
  });

  test("outside select mode, tapping a card's empty space opens its details", () => {
    render(<LinkManager initialLinks={[a]} />);

    fireEvent.click(cards().getAllByRole("listitem")[0]);

    expect(screen.getByRole("complementary", { name: "A" })).toBeDefined();
  });
});

describe("the phone's bottom bar", () => {
  const a = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000a1", url: "https://a.com", title: "A", createdAt: "2026-10-01T12:00:00.000Z", readAt: "2026-10-02T12:00:00.000Z" };
  const b = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000b2", url: "https://b.com", title: "B", createdAt: "2026-10-02T12:00:00.000Z" };
  const bar = () => within(screen.getByRole("navigation", { name: "Phone menu" }));

  test("switches between Home and Unread, within thumb's reach", () => {
    render(<LinkManager initialLinks={[a, b]} />);

    fireEvent.click(bar().getByRole("button", { name: "Unread" }));
    expect(screen.getByRole("heading", { name: "Unread" })).toBeDefined();
    expect(bar().getByRole("button", { name: "Unread" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(bar().getByRole("button", { name: "Home" }));
    expect(screen.getByRole("heading", { name: "Recently saved" })).toBeDefined();
    expect(bar().getByRole("button", { name: "Home" }).getAttribute("aria-pressed")).toBe("true");
  });

  test("You goes to the account page; in the demo (no account) it offers signing in", () => {
    const { unmount } = render(<LinkManager initialLinks={[a]} user={{ name: "Ada" }} />);
    expect(bar().getByRole("link", { name: "You" }).getAttribute("href")).toBe("/account");
    unmount();

    render(<LinkManager initialLinks={[a]} />);
    expect(bar().getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/");
  });

  test("slides away while scrolling down to read, and comes back when scrolling up", () => {
    render(<LinkManager initialLinks={[a, b]} />);
    const nav = screen.getByRole("navigation", { name: "Phone menu" });

    act(() => {
      window.scrollY = 400;
      window.dispatchEvent(new Event("scroll"));
    });
    expect(nav.className).toContain("translate-y-[calc(100%+2rem)]");

    act(() => {
      window.scrollY = 300;
      window.dispatchEvent(new Event("scroll"));
    });
    expect(nav.className).not.toContain("translate-y-[calc(100%+2rem)]");
    window.scrollY = 0;
  });

  test("+ opens the save box in a sheet, ready to type, and saving closes it", async () => {
    render(<LinkManager initialLinks={[]} />);

    fireEvent.click(bar().getByRole("button", { name: "Save a link" }));
    const sheet = within(screen.getByRole("dialog", { name: "Save a link" }));
    const field = sheet.getByPlaceholderText("Paste a link...");
    expect(document.activeElement).toBe(field);

    fireEvent.change(field, { target: { value: "https://example.com/from-phone" } });
    await act(async () => {
      fireEvent.click(sheet.getByRole("button", { name: "Save" }));
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cards().getByRole("link", { name: "example.com" })).toBeDefined();
  });

  test("a failed save keeps the sheet open, with the reason", async () => {
    render(<LinkManager initialLinks={[b]} />);

    fireEvent.click(bar().getByRole("button", { name: "Save a link" }));
    const sheet = within(screen.getByRole("dialog", { name: "Save a link" }));
    fireEvent.change(sheet.getByPlaceholderText("Paste a link..."), { target: { value: "https://b.com" } });
    await act(async () => {
      fireEvent.click(sheet.getByRole("button", { name: "Save" }));
    });

    expect(sheet.getByRole("alert").textContent).toBe("You already saved this link!");
  });
});

describe("folders inside folders", () => {
  const work = { id: "f1", name: "Work" };
  const clients = { id: "f2", name: "Clients", parentId: "f1" };
  const acme = { id: "f3", name: "Acme", parentId: "f2" };
  const home = { id: "f4", name: "Home" };
  const brief = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000c1", url: "https://brief.com", title: "Brief", createdAt: "2026-10-01T12:00:00.000Z", folderId: "f3" };
  const plan = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000c2", url: "https://plan.com", title: "Plan", createdAt: "2026-10-02T12:00:00.000Z", folderId: "f1" };
  const sidebar = () => within(screen.getByRole("list", { name: "Folders" }));
  const show = (name: string) => fireEvent.click(sidebar().getByRole("button", { name: `Show folders in ${name}` }));

  function renderTree(links = [brief, plan]) {
    return render(<LinkManager initialLinks={links} initialFolders={[work, clients, acme, home]} />);
  }

  test("the sidebar shows a tree: folders inside open with an arrow, and counts include them", () => {
    renderTree();

    expect(sidebar().queryByRole("button", { name: "Clients" })).toBeNull();
    expect(sidebar().getByRole("button", { name: "Work" }).textContent).toContain("2");
    show("Work");
    expect(sidebar().getByRole("button", { name: "Clients" }).textContent).toContain("1");
    expect(sidebar().getByRole("button", { name: "Hide folders in Work" }).getAttribute("aria-expanded")).toBe("true");
    // Remembered on this device.
    expect(localStorage.getItem("linkwell:open-folders")).toBe('["f1"]');
  });

  test("the keyboard moves through the tree, opens and closes it", () => {
    renderTree();
    const workButton = sidebar().getByRole("button", { name: "Work" });
    workButton.focus();

    fireEvent.keyDown(workButton, { key: "ArrowRight" });
    expect(sidebar().getByRole("button", { name: "Clients" })).toBeDefined();
    fireEvent.keyDown(workButton, { key: "ArrowRight" });
    expect(document.activeElement).toBe(sidebar().getByRole("button", { name: "Clients" }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(sidebar().getByRole("button", { name: "Home" }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(workButton);
    fireEvent.keyDown(workButton, { key: "ArrowLeft" });
    expect(sidebar().queryByRole("button", { name: "Clients" })).toBeNull();
  });

  test("an open folder shows where it is, the folders inside as tiles, then its own links", () => {
    renderTree();
    fireEvent.click(sidebar().getByRole("button", { name: "Work" }));
    show("Work");
    fireEvent.click(sidebar().getByRole("button", { name: "Clients" }));

    const trail = within(screen.getByRole("navigation", { name: "Folder path" }));
    expect(trail.getByRole("button", { name: "Work" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Clients" })).toBeDefined();
    const tiles = within(screen.getByRole("list", { name: "Folders in Clients" }));
    expect(tiles.getByRole("button", { name: "Acme" }).textContent).toContain("1");
    expect(screen.getByText("No links in Clients itself.")).toBeDefined();

    fireEvent.click(screen.getByRole("checkbox", { name: "Also show the links in these folders" }));
    expect(cards().getByRole("link", { name: "Brief" })).toBeDefined();

    fireEvent.click(tiles.getByRole("button", { name: "Acme" }));
    expect(screen.getByRole("heading", { name: "Acme" })).toBeDefined();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Folder path" })).getByRole("button", { name: "Work" }));
    expect(screen.getByRole("heading", { name: "Work" })).toBeDefined();
    expect(cards().getByRole("link", { name: "Plan" })).toBeDefined();
  });

  test("makes a folder inside the open one", async () => {
    vi.mocked(createFolder).mockResolvedValueOnce({ id: "f9", name: "Ideas", parentId: "f4" });
    renderTree();
    fireEvent.click(sidebar().getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));

    fireEvent.change(screen.getByRole("textbox", { name: "New folder inside" }), { target: { value: "Ideas" } });
    await act(async () => {
      fireEvent.click(within(screen.getByRole("region", { name: "Edit folder" })).getByRole("button", { name: "Create" }));
    });

    expect(createFolder).toHaveBeenCalledWith("Ideas", "f4");
    expect(within(screen.getByRole("list", { name: "Folders in Home" })).getByRole("button", { name: "Ideas" })).toBeDefined();
  });

  test("moves a folder, never into itself, with Undo", async () => {
    renderTree();
    fireEvent.click(sidebar().getByRole("button", { name: "Work" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));
    const menu = screen.getByRole("combobox", { name: "Move folder to" });

    // Work, and the folders inside it, aren't offered.
    expect(within(menu).getAllByRole("option").map((option) => option.textContent)).toEqual(["Top level", "Home"]);
    await act(async () => {
      fireEvent.change(menu, { target: { value: "f4" } });
    });
    expect(moveFolder).toHaveBeenCalledWith("f1", "f4", undefined);
    expect(screen.getByText('"Work" moved to Home')).toBeDefined();
    expect(within(screen.getByRole("navigation", { name: "Folder path" })).getByRole("button", { name: "Home" })).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    // Back where it was: first at the top level.
    expect(moveFolder).toHaveBeenLastCalledWith("f1", null, 0);
  });

  test("a refused move says why", async () => {
    vi.mocked(moveFolder).mockResolvedValueOnce('There\'s already a folder called "Work" in Home.');
    renderTree();
    fireEvent.click(sidebar().getByRole("button", { name: "Work" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));

    await act(async () => {
      fireEvent.change(screen.getByRole("combobox", { name: "Move folder to" }), { target: { value: "f4" } });
    });

    expect(screen.getByRole("alert").textContent).toBe('There\'s already a folder called "Work" in Home.');
    // Still at the top level: the path only has the phone's way back to Folders.
    const path = within(screen.getByRole("navigation", { name: "Folder path" }));
    expect(path.getAllByRole("button").map((button) => button.textContent)).toEqual(["Folders"]);
  });

  test("deleting a folder with folders inside asks, moves everything up, and Undo moves it back", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(true);
    const inClients = { ...brief, folderId: "f2" };
    renderTree([inClients, plan]);
    show("Work");
    fireEvent.click(sidebar().getByRole("button", { name: "Clients" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));
    });

    expect(confirm).toHaveBeenCalledWith('Delete "Clients"? Its 1 folder and 1 link move up into Work.');
    expect(deleteFolder).toHaveBeenCalledWith("f2");
    fireEvent.click(sidebar().getByRole("button", { name: "Work" }));
    expect(within(screen.getByRole("list", { name: "Folders in Work" })).getByRole("button", { name: "Acme" })).toBeDefined();
    expect(cards().getByRole("link", { name: "Brief" })).toBeDefined();

    vi.mocked(restoreFolder).mockResolvedValueOnce({ id: "f2", name: "Clients", parentId: "f1" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    const tiles = within(screen.getByRole("list", { name: "Folders in Work" }));
    expect(tiles.getByRole("button", { name: "Clients" })).toBeDefined();
    expect(tiles.queryByRole("button", { name: "Acme" })).toBeNull();
    expect(cards().queryByRole("link", { name: "Brief" })).toBeNull();
  });

  test("cancelling that question keeps the folder", () => {
    vi.spyOn(window, "confirm").mockReturnValueOnce(false);
    renderTree();
    fireEvent.click(sidebar().getByRole("button", { name: "Work" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));

    fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));

    expect(deleteFolder).not.toHaveBeenCalled();
  });

  test("folder menus show the tree, indented", () => {
    renderTree();
    fireEvent.change(screen.getByPlaceholderText("Paste a link..."), { target: { value: "https://new.com" } });

    const options = within(screen.getByRole("combobox", { name: "Save to folder" })).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "No folder",
      "Work",
      "   Clients",
      "      Acme",
      "Home",
      "New folder…",
    ]);
  });
});

describe("Home", () => {
  beforeEach(() => window.history.replaceState(null, "", "/"));
  const work = { id: "f1", name: "Work" };
  const home = { id: "f2", name: "Home stuff", pinned: true };
  const inside = { id: "f3", name: "Clients", parentId: "f1" };
  const a = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000d1", url: "https://a.com", title: "A", createdAt: "2026-10-01T12:00:00.000Z", folderId: "f3", image: "https://a.com/a.png" };
  const b = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000d2", url: "https://b.com", title: "B", createdAt: "2026-10-02T12:00:00.000Z", readAt: "2026-10-03T12:00:00.000Z" };
  const c = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000d3", url: "https://c.com", title: "C", createdAt: "2026-10-03T12:00:00.000Z", status: "broken" as const };

  test("is the first screen: a greeting, then short sections with See all", () => {
    render(<LinkManager initialLinks={[a, b, c]} initialFolders={[work, home, inside]} />);

    expect(screen.getByText(/^Good (night|morning|afternoon|evening)$/)).toBeDefined();
    expect(within(screen.getByRole("list", { name: "Unread links" })).getAllByRole("link").map((l) => l.textContent)).toEqual(["C", "A"]);
    expect(within(screen.getByRole("list", { name: "Recently saved" })).getAllByRole("link").map((l) => l.textContent)).toEqual(["C", "B", "A"]);
    expect(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("button", { name: "Home" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "See all unread links" }));
    expect(screen.getByRole("heading", { name: "Unread" })).toBeDefined();
    expect(window.location.search).toBe("?list=unread");
  });

  test("shows top-level folders as tiles, pinned ones first, with pictures from the folders inside too", () => {
    render(<LinkManager initialLinks={[a, b, c]} initialFolders={[work, home, inside]} />);

    const tiles = within(screen.getByRole("list", { name: "Your folders" })).getAllByRole("button");
    expect(tiles.map((tile) => tile.textContent)).toEqual(["Home stuff0 links", "Work1 link"]);
    expect(within(tiles[0]).getByRole("img", { name: "Pinned" })).toBeDefined();
    expect(tiles[1].querySelector("img")?.getAttribute("src")).toBe("https://a.com/a.png");

    fireEvent.click(tiles[1]);
    expect(screen.getByRole("heading", { name: "Work" })).toBeDefined();
  });

  test("nudges about broken links and links not in a folder; Sort them opens them in Select mode", () => {
    render(<LinkManager initialLinks={[a, b, c]} initialFolders={[work]} />);

    fireEvent.click(screen.getByRole("button", { name: "Sort them" }));

    expect(screen.getByRole("heading", { name: "Not in a folder" })).toBeDefined();
    expect(shownTitlesOnCards().filter((title) => title !== "View archived copy")).toEqual(["C", "B"]);
    expect(screen.getByRole("toolbar", { name: "Selected links" })).toBeDefined();
  });

  test("empty sections hide themselves", () => {
    render(<LinkManager initialLinks={[b]} />);

    expect(screen.queryByRole("list", { name: "Unread links" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Your folders" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sort them" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: /broken/ })).toBeNull();
  });

  test("with nothing saved yet, shows the drawing and how to start", () => {
    render(<LinkManager initialLinks={[]} />);

    expect(screen.getByText("No links yet. Add your first one above.")).toBeDefined();
  });

  test("a folder can be pinned to Home from its Edit folder panel", async () => {
    render(<LinkManager initialLinks={[a]} initialFolders={[work, { id: "f4", name: "Later" }]} />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("button", { name: "Later" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));

    await act(async () => {
      fireEvent.click(screen.getByRole("checkbox", { name: "Pin to Home (shown first there)" }));
    });
    expect(setFolderPinned).toHaveBeenCalledWith("f4", true);

    fireEvent.click(within(screen.getByRole("navigation", { name: "Your lists" })).getByRole("button", { name: "Home" }));
    expect(within(screen.getByRole("list", { name: "Your folders" })).getAllByRole("button")[0].textContent).toContain("Later");
  });
});

function shownTitlesOnCards() {
  return cards().getAllByRole("link").map((link) => link.textContent);
}

describe("sliding along the phone's tab bar, like Instagram", () => {
  const a = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000e1", url: "https://a.com", title: "A", createdAt: "2026-10-01T12:00:00.000Z" };

  // jsdom has no layout: give the bar a size, 500 pixels wide (100 per place).
  function sizeBar(nav: HTMLElement) {
    nav.getBoundingClientRect = () => ({ left: 0, top: 700, width: 516, height: 60, right: 516, bottom: 760, x: 0, y: 700, toJSON() {} });
    nav.setPointerCapture = () => {};
  }

  test("press, slide and let go opens the tab under the finger; a short tap still works", () => {
    render(<LinkManager initialLinks={[a]} />);
    const nav = screen.getByRole("navigation", { name: "Phone menu" });
    sizeBar(nav);
    const home = within(nav).getByRole("button", { name: "Home" });

    // From Home (place 0) across to Unread (place 3).
    fireEvent.pointerDown(home, { pointerId: 1, clientX: 50, clientY: 730 });
    fireEvent.pointerMove(nav, { pointerId: 1, clientX: 200, clientY: 730 });
    fireEvent.pointerMove(nav, { pointerId: 1, clientX: 360, clientY: 730 });
    // While sliding, the place under the finger lights up.
    expect(within(nav).getByRole("button", { name: "Unread" }).className).toContain("text-ink");
    fireEvent.pointerUp(nav, { pointerId: 1, clientX: 360, clientY: 730 });
    // The click the drag ends with is ignored (it would open Home).
    fireEvent.click(home);

    expect(screen.getByRole("heading", { name: "Unread" })).toBeDefined();

    // A plain tap.
    fireEvent.click(within(nav).getByRole("button", { name: "Folders" }));
    expect(window.location.search).toBe("?list=folders");
  });

  test("letting go on the + opens the save box; sliding off the bar cancels", () => {
    render(<LinkManager initialLinks={[a]} />);
    const nav = screen.getByRole("navigation", { name: "Phone menu" });
    sizeBar(nav);
    const home = within(nav).getByRole("button", { name: "Home" });

    fireEvent.pointerDown(home, { pointerId: 2, clientX: 50, clientY: 730 });
    fireEvent.pointerMove(nav, { pointerId: 2, clientX: 360, clientY: 730 });
    fireEvent.pointerUp(nav, { pointerId: 2, clientX: 360, clientY: 500 });
    expect(screen.queryByRole("heading", { name: "Unread" })).toBeNull();

    fireEvent.pointerDown(home, { pointerId: 3, clientX: 50, clientY: 730 });
    fireEvent.pointerMove(nav, { pointerId: 3, clientX: 260, clientY: 730 });
    fireEvent.pointerUp(nav, { pointerId: 3, clientX: 260, clientY: 730 });
    expect(screen.getByRole("dialog", { name: "Save a link" })).toBeDefined();
  });
});

describe("drag and drop", () => {
  const work = { id: "f1", name: "Work", position: 0 };
  const clients = { id: "f2", name: "Clients", parentId: "f1", position: 0 };
  const home = { id: "f4", name: "Home", position: 1 };
  const plan = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000d1", url: "https://plan.com", title: "Plan", createdAt: "2026-10-02T12:00:00.000Z" };
  const memo = { id: "5f0c6c1e-1b1a-4c3e-9a7e-0000000000d2", url: "https://memo.com", title: "Memo", createdAt: "2026-10-01T12:00:00.000Z" };
  const sidebar = () => within(screen.getByRole("list", { name: "Folders" }));
  const row = (name: string) => sidebar().getByRole("button", { name });
  const card = (title: string) => cards().getByRole("link", { name: title }).closest("li[class*='glass']") as HTMLElement;
  const mouse = { pointerId: 1, pointerType: "mouse", button: 0 };

  function renderFolders(links = [plan, memo]) {
    return render(<LinkManager initialLinks={links} initialFolders={[work, clients, home]} />);
  }

  // jsdom has no layout: say what's under the pointer, and how big each row is
  // (40 pixels tall, from the top of the window).
  function pointAt(element: HTMLElement) {
    document.elementFromPoint = () => element;
    element.getBoundingClientRect = () => ({ left: 0, top: 100, width: 200, height: 40, right: 200, bottom: 140, x: 0, y: 100, toJSON() {} });
  }

  // A mouse drag from `from` to the middle of `to` (or a spot in it).
  function mouseDrag(from: HTMLElement, to: HTMLElement, y = 120) {
    fireEvent.pointerDown(from, { ...mouse, clientX: 10, clientY: 300 });
    pointAt(to);
    fireEvent.pointerMove(window, { ...mouse, clientX: 30, clientY: 200 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 50, clientY: y });
  }

  test("a link dropped on a sidebar folder moves there, with Undo", async () => {
    renderFolders();

    mouseDrag(card("Plan"), row("Home"));
    // The folder lights up, and the link's ghost follows the pointer.
    expect(row("Home").className).toContain("drop-into");
    expect(screen.getByText("Over Home")).toBeDefined();
    // The click the drag ends with doesn't open the link's details.
    await act(async () => {
      fireEvent.pointerUp(window, { ...mouse, clientX: 50, clientY: 120 });
      fireEvent.click(card("Plan"));
    });
    expect(screen.queryByRole("complementary")).toBeNull();

    expect(moveLinksToFolder).toHaveBeenCalledWith([plan.id], "f4");
    expect(screen.getByText("Moved to Home")).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(moveLinksToFolder).toHaveBeenLastCalledWith([plan.id], null);
  });

  test("on Home, a link from Recently saved dropped on a folder tile moves there", async () => {
    window.history.replaceState(null, "", "/");
    renderFolders();
    const row = within(screen.getByRole("list", { name: "Recently saved" })).getByText("Plan").closest("li")!;
    const tile = within(screen.getByRole("list", { name: "Your folders" })).getByText("Home").closest("button")!;

    mouseDrag(row, tile);
    await act(async () => {
      fireEvent.pointerUp(window, { ...mouse, clientX: 50, clientY: 120 });
    });

    expect(moveLinksToFolder).toHaveBeenCalledWith([plan.id], "f4");
  });

  test("links ticked in Select mode move together", async () => {
    renderFolders();
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Plan" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Memo" }));

    mouseDrag(card("Plan"), row("Work"));
    expect(screen.getByText("Moving 2 links")).toBeDefined();
    await act(async () => {
      fireEvent.pointerUp(window, { ...mouse, clientX: 50, clientY: 120 });
    });

    expect(moveLinksToFolder).toHaveBeenCalledWith([plan.id, memo.id], "f1");
    expect(screen.getByText("2 links moved to Work")).toBeDefined();
  });

  test("a folder dropped near the top of another goes before it; in the middle, inside it", async () => {
    renderFolders();

    mouseDrag(row("Home"), row("Work"), 102);
    await act(async () => {
      fireEvent.pointerUp(window, { ...mouse, clientX: 50, clientY: 102 });
    });
    expect(moveFolder).toHaveBeenCalledWith("f4", null, 0);
    expect(sidebar().getAllByRole("button", { name: /^(Work|Home)$/ }).map((b) => b.textContent?.replace(/\d/g, ""))).toEqual(["Home", "Work"]);
    expect(screen.getByText('"Home" moved up')).toBeDefined();

    mouseDrag(row("Home"), row("Work"));
    await act(async () => {
      fireEvent.pointerUp(window, { ...mouse, clientX: 50, clientY: 120 });
    });
    expect(moveFolder).toHaveBeenLastCalledWith("f4", "f1", undefined);
    expect(screen.getByText('"Home" moved to Work')).toBeDefined();
  });

  test("a folder can't be dropped inside itself, and Esc puts it back", () => {
    renderFolders();
    fireEvent.click(sidebar().getByRole("button", { name: "Show folders in Work" }));

    mouseDrag(row("Work"), row("Clients"));
    expect(row("Clients").className).not.toContain("drop-into");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(window, { ...mouse, clientX: 50, clientY: 120 });

    expect(moveFolder).not.toHaveBeenCalled();
    expect(screen.getByText("Work put back")).toBeDefined();
  });

  test("a finger presses and holds to pick a link up; moving at once scrolls instead", async () => {
    vi.useFakeTimers();
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    renderFolders();
    const finger = { pointerId: 7, pointerType: "touch" };

    // Moving straight away is a scroll: nothing is picked up.
    fireEvent.pointerDown(card("Plan"), { ...finger, clientX: 10, clientY: 300 });
    fireEvent.pointerMove(window, { ...finger, clientX: 10, clientY: 250 });
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Picked up Plan", { exact: false })).toBeNull();

    // Holding still picks it up, with a small buzz.
    fireEvent.pointerDown(card("Plan"), { ...finger, clientX: 10, clientY: 300 });
    act(() => vi.advanceTimersByTime(400));
    expect(vibrate).toHaveBeenCalled();
    expect(screen.getByText("Picked up Plan", { exact: false })).toBeDefined();
    // Phones have no sidebar: the folders show at the bottom to drop on.
    const panel = screen.getByText("Drop on a folder").parentElement!;
    vi.useRealTimers();
    pointAt(within(panel).getByText("Work"));
    fireEvent.pointerMove(window, { ...finger, clientX: 50, clientY: 120 });
    await act(async () => {
      fireEvent.pointerUp(window, { ...finger, clientX: 50, clientY: 120 });
    });

    expect(moveLinksToFolder).toHaveBeenCalledWith([plan.id], "f1");
  });

  test("the keyboard moves folders with Alt and the arrows", async () => {
    renderFolders();

    await act(async () => {
      fireEvent.keyDown(row("Home"), { key: "ArrowUp", altKey: true });
    });
    expect(moveFolder).toHaveBeenLastCalledWith("f4", null, 0);
    // Alt+→: into the folder above it (Work is below Home now, so nothing).
    fireEvent.keyDown(row("Home"), { key: "ArrowRight", altKey: true });
    expect(screen.getByText("There's no folder above Home to put it in")).toBeDefined();

    await act(async () => {
      fireEvent.keyDown(row("Work"), { key: "ArrowRight", altKey: true });
    });
    expect(moveFolder).toHaveBeenLastCalledWith("f1", "f4", undefined);
    // Alt+←: out one level, just after the folder it was in.
    await act(async () => {
      fireEvent.keyDown(row("Work"), { key: "ArrowLeft", altKey: true });
    });
    expect(moveFolder).toHaveBeenLastCalledWith("f1", null, 1);
  });

  test("the sidebar can sort folders A to Z, remembered on this device", () => {
    renderFolders();
    const names = () => sidebar().getAllByRole("button", { name: /^(Work|Home)$/ }).map((b) => b.textContent?.replace(/\d/g, ""));
    expect(names()).toEqual(["Work", "Home"]);

    fireEvent.change(screen.getByRole("combobox", { name: "Folder order" }), { target: { value: "name" } });
    expect(names()).toEqual(["Home", "Work"]);
    expect(localStorage.getItem("linkwell:folder-order")).toBe("name");
    // In A to Z, up and down aren't yours to choose.
    fireEvent.keyDown(row("Home"), { key: "ArrowDown", altKey: true });
    expect(moveFolder).not.toHaveBeenCalled();
    expect(screen.getByText("Folders are sorted A to Z", { exact: false })).toBeDefined();
  });

  test("the Edit folder panel has Move up and Move down, with Undo", async () => {
    renderFolders();
    fireEvent.click(row("Home"));
    fireEvent.click(screen.getByRole("button", { name: "Edit folder" }));
    expect(screen.getByRole("button", { name: "Move down" }).getAttribute("aria-disabled")).toBe("true");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Move up" }));
    });
    expect(moveFolder).toHaveBeenCalledWith("f4", null, 0);
    expect(screen.getByText('"Home" moved up')).toBeDefined();
    expect(screen.getByRole("button", { name: "Move up" }).getAttribute("aria-disabled")).toBe("true");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(moveFolder).toHaveBeenLastCalledWith("f4", null, 1);
  });
});

describe("a long list (v2.5)", () => {
  const many: Link[] = Array.from({ length: 120 }, (_, i) => ({
    id: String(i),
    url: `https://example.com/${i}`,
    title: `Link ${i}`,
    tags: [],
    createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString(),
  }));

  test("draws 50 links at a time, and Show more draws the next 50", () => {
    render(<LinkManager initialLinks={many} />);

    expect(cardCount()).toBe(50);
    expect(screen.getByText("120 links")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Show more links" }));
    expect(cardCount()).toBe(100);
    fireEvent.click(screen.getByRole("button", { name: "Show more links" }));
    expect(cardCount()).toBe(120);
    expect(screen.queryByRole("button", { name: "Show more links" })).toBeNull();
  });

  test("Select all ticks all 120, not just the ones drawn", () => {
    render(<LinkManager initialLinks={many} />);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(screen.getByRole("button", { name: "Select all 120" }));

    expect(screen.getByText("120 selected")).toBeDefined();
  });

  test("search also looks inside tags now", () => {
    render(<LinkManager initialLinks={[...many.slice(0, 3), { ...many[3], tags: ["sourdough"] }]} />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search links" }), { target: { value: "sourdough" } });

    expect(cardCount()).toBe(1);
  });
});
