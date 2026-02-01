import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./Button";
import { testA11y } from "@/test/a11y";

describe("Button", () => {
  it("should render button with text", () => {
    render(<Button>Click me</Button>);

    expect(screen.getByRole("button")).toHaveTextContent("Click me");
  });

  it("should map default variant to outline", () => {
    render(<Button>Default</Button>);

    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("data-variant", "outline");
  });

  it("should map primary variant to filled default", () => {
    render(<Button variant="primary">Primary</Button>);

    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("data-variant", "default");
  });

  it("should call onClick handler", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();

    render(<Button onClick={onClick}>Click</Button>);

    await user.click(screen.getByRole("button"));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("should be disabled when disabled prop is true", () => {
    render(<Button disabled>Disabled</Button>);

    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("should apply custom className", () => {
    render(<Button className="custom-class">Custom</Button>);

    expect(screen.getByRole("button")).toHaveClass("custom-class");
  });

  describe("Accessibility", () => {
    it("should have no a11y violations with default variant", async () => {
      const result = render(<Button>Click me</Button>);
      await testA11y(result);
    });

    it("should have no a11y violations with primary variant", async () => {
      const result = render(<Button variant="primary">Primary Action</Button>);
      await testA11y(result);
    });

    it("should have no a11y violations when disabled", async () => {
      const result = render(<Button disabled>Disabled</Button>);
      await testA11y(result);
    });

    it("should have no a11y violations with icon button", async () => {
      const result = render(
        <Button aria-label="Close dialog">
          <span aria-hidden="true">×</span>
        </Button>
      );
      await testA11y(result);
    });
  });
});
