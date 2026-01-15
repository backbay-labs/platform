import React, { useEffect } from "react";
import { describe, expect, it } from "vitest";
import { act, render, waitFor } from "@/test/testUtils";
import { DockProvider, useDock } from "@/shell/dock";

function DockHarness({ onReady }: { onReady: (dock: any) => void }) {
  const dock = useDock();

  useEffect(() => {
    onReady(dock);
  }, [dock, onReady]);

  return (
    <div>
      {dock.capsules.map((capsule) => (
        <div key={capsule.id} data-testid={`capsule-${capsule.id}`} data-view={capsule.viewMode} />
      ))}
    </div>
  );
}

describe("DockContext default view modes", () => {
  it("opens action capsules in compact mode by default", async () => {
    let dockRef: any = null;

    render(
      <DockProvider>
        <DockHarness onReady={(dock) => { dockRef = dock; }} />
      </DockProvider>
    );

    await waitFor(() => expect(dockRef).not.toBeNull());

    act(() => {
      dockRef?.openCapsule({ id: "action-1", kind: "action", title: "Action Capsule" });
    });

    await waitFor(() => expect(dockRef?.capsules.length).toBe(1));
    expect(dockRef?.capsules[0]?.viewMode).toBe("compact");
  });

  it("opens output capsules in expanded mode by default", async () => {
    let dockRef: any = null;

    render(
      <DockProvider>
        <DockHarness onReady={(dock) => { dockRef = dock; }} />
      </DockProvider>
    );

    await waitFor(() => expect(dockRef).not.toBeNull());

    act(() => {
      dockRef?.openCapsule({ id: "output-1", kind: "output", title: "Output Capsule" });
    });

    await waitFor(() => expect(dockRef?.capsules.length).toBe(1));
    expect(dockRef?.capsules[0]?.viewMode).toBe("expanded");
  });

  it("restores capsules without forcing expanded view", async () => {
    let dockRef: any = null;

    render(
      <DockProvider>
        <DockHarness onReady={(dock) => { dockRef = dock; }} />
      </DockProvider>
    );

    await waitFor(() => expect(dockRef).not.toBeNull());

    act(() => {
      dockRef?.openCapsule({ id: "action-2", kind: "action", title: "Action Capsule" });
    });

    await waitFor(() => expect(dockRef?.capsules.length).toBe(1));

    act(() => {
      dockRef?.minimizeCapsule("action-2");
      dockRef?.restoreCapsule("action-2");
    });

    await waitFor(() => expect(dockRef?.capsules[0]?.isMinimized).toBe(false));
    expect(dockRef?.capsules[0]?.viewMode).toBe("compact");
  });
});
