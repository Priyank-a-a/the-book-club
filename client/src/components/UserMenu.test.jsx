import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Layout from "./Layout.jsx";
import UserMenu from "./UserMenu.jsx";

describe("UserMenu", () => {
  it("shows only an icon button by default, no demo-reader text", () => {
    render(<UserMenu />);
    const button = screen.getByRole("button", { name: /open profile/i });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Demo reader")).not.toBeInTheDocument();
    expect(screen.queryByText(/no sign-in/i)).not.toBeInTheDocument();
  });

  it("opens the profile card with demo reader details on click", async () => {
    const user = userEvent.setup();
    render(<UserMenu />);
    await user.click(screen.getByRole("button", { name: /open profile/i }));

    const card = screen.getByRole("dialog", { name: /profile details/i });
    expect(card).toHaveTextContent("Demo reader");
    expect(card).toHaveTextContent("Book club member");
    expect(card).toHaveTextContent("No sign-in required");
    expect(screen.getByText("DR")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /open profile/i }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("toggles closed when the icon is clicked again", async () => {
    const user = userEvent.setup();
    render(<UserMenu />);
    const button = screen.getByRole("button", { name: /open profile/i });
    await user.click(button);
    await user.click(button);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the icon", async () => {
    const user = userEvent.setup();
    render(<UserMenu />);
    const button = screen.getByRole("button", { name: /open profile/i });
    await user.click(button);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("closes when clicking outside but stays open when clicking inside", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <p>outside</p>
        <UserMenu />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: /open profile/i }));
    await user.click(screen.getByText("Demo reader"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByText("outside"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders custom user initials", async () => {
    const user = userEvent.setup();
    render(
      <UserMenu
        user={{ name: "ada  lovelace  byron", role: "r", access: "a", storage: "s" }}
      />,
    );
    await user.click(screen.getByRole("button", { name: /open profile/i }));
    expect(screen.getByText("AL")).toBeInTheDocument();
  });
});

describe("Layout", () => {
  it("renders brand link and profile icon instead of the old meta text", () => {
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /book club notes/i })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("button", { name: /open profile/i })).toBeInTheDocument();
    expect(screen.queryByText(/demo reader · no sign-in/i)).not.toBeInTheDocument();
  });
});
