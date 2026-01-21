import React from "react";
import { useResizableDrawer } from "../../hooks/useResizableDrawer";
import type { ShellMode } from "../modes/types";

interface ResizableDrawerProps {
  mode: ShellMode;
  children: (props: { collapsed: boolean; width: number }) => React.ReactNode;
}

export function ResizableDrawer({ mode, children }: ResizableDrawerProps) {
  const { width, collapsed, isDragging, handleMouseDown, handleDoubleClick } = useResizableDrawer({ mode });

  return (
    <div
      className={`resizable-drawer${isDragging ? " resizable-drawer--dragging" : ""}`}
      style={{ "--drawer-width": `${width}px` } as React.CSSProperties}
    >
      {children({ collapsed, width })}
      <div
        className="resizable-drawer-handle"
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
      />
    </div>
  );
}
