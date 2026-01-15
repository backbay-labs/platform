import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";

/**
 * Button component from the Cyntra Mission Control design system.
 *
 * Wraps the base `@oos/ag-ui-ext` Button with our variant mapping:
 * - `primary` → filled gold accent
 * - `default` → outlined
 * - `ghost` → minimal hover state
 * - `destructive` → error color
 */
const meta = {
  title: "UI/Button",
  component: Button,
  parameters: {
    layout: "centered",
  },
  tags: ["autodocs"],
  argTypes: {
    variant: {
      control: "select",
      options: ["default", "primary", "outline", "ghost", "destructive"],
      description: "Visual style variant",
    },
    disabled: {
      control: "boolean",
      description: "Whether the button is disabled",
    },
    children: {
      control: "text",
      description: "Button content",
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Default outline style button
 */
export const Default: Story = {
  args: {
    children: "Default Button",
  },
};

/**
 * Primary filled button for main actions
 */
export const Primary: Story = {
  args: {
    variant: "primary",
    children: "Primary Action",
  },
};

/**
 * Ghost button for secondary actions
 */
export const Ghost: Story = {
  args: {
    variant: "ghost",
    children: "Ghost Button",
  },
};

/**
 * Destructive button for dangerous actions
 */
export const Destructive: Story = {
  args: {
    variant: "destructive",
    children: "Delete Item",
  },
};

/**
 * Disabled state
 */
export const Disabled: Story = {
  args: {
    disabled: true,
    children: "Disabled",
  },
};

/**
 * Button with icon
 */
export const WithIcon: Story = {
  args: {
    children: (
      <>
        <span aria-hidden="true">+</span> Add Item
      </>
    ),
  },
};

/**
 * All variants displayed together
 */
export const AllVariants: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap" }}>
      <Button variant="default">Default</Button>
      <Button variant="primary">Primary</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Destructive</Button>
      <Button disabled>Disabled</Button>
    </div>
  ),
};
