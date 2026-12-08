import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutosave } from "@/hooks/use-autosave";
import type { TiptapDocumentContent } from "@/types/database";

const docId = "11111111-1111-4111-8111-111111111111";

function makeDoc(text: string): TiptapDocumentContent {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text }],
      },
    ],
  };
}

describe("useAutosave optimistic concurrency hook", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("debounces edits, sends expectedVersion, and transitions saving -> saved", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: docId,
          version: 2,
          updatedAt: "2026-12-08T12:00:00.000Z",
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() =>
      useAutosave({
        documentId: docId,
        initialVersion: 1,
        initialUpdatedAt: "2026-12-08T11:55:00.000Z",
        canEdit: true,
        debounceMs: 500,
      }),
    );

    act(() => {
      result.current.scheduleSave(makeDoc("First"));
      result.current.scheduleSave(makeDoc("Second"));
    });

    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      content: makeDoc("Second"),
      expectedVersion: 1,
    });
    expect(result.current.status).toBe("saved");
    expect(result.current.version).toBe(2);
  });

  it("serializes queued edits while a save is in-flight so older saves never overwrite newer content", async () => {
    let resolveFirst!: (value: Response) => void;
    const firstPromise = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });

    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: docId,
            version: 3,
            updatedAt: "2026-12-08T12:01:00.000Z",
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() =>
      useAutosave({
        documentId: docId,
        initialVersion: 1,
        initialUpdatedAt: "2026-12-08T11:55:00.000Z",
        canEdit: true,
        debounceMs: 400,
      }),
    );

    act(() => {
      result.current.scheduleSave(makeDoc("Edit 1"));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("saving");

    // New edit arrives while first request is still in flight
    act(() => {
      result.current.scheduleSave(makeDoc("Edit 2"));
    });

    // Must not start a parallel PATCH while request 1 is active
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirst(
        new Response(
          JSON.stringify({
            id: docId,
            version: 2,
            updatedAt: "2026-12-08T12:00:30.000Z",
          }),
          { status: 200 },
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    // Queued Edit 2 flushes immediately with updated expectedVersion: 2
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, secondInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(secondInit.body))).toEqual({
      content: makeDoc("Edit 2"),
      expectedVersion: 2,
    });
    expect(result.current.status).toBe("saved");
    expect(result.current.version).toBe(3);
  });

  it("surfaces 409 version conflicts without overwriting and clears on resetVersion", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: "CONFLICT",
          error: "Version mismatch",
          latestVersion: 5,
        }),
        { status: 409 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() =>
      useAutosave({
        documentId: docId,
        initialVersion: 2,
        initialUpdatedAt: "2026-12-08T11:55:00.000Z",
        canEdit: true,
        debounceMs: 300,
      }),
    );

    await act(async () => {
      await result.current.saveNow(makeDoc("Stale edit"));
    });

    expect(result.current.status).toBe("conflict");
    expect(result.current.errorMessage).toContain("Version mismatch");

    act(() => {
      result.current.resetVersion(5, "2026-12-08T12:02:00.000Z");
    });

    expect(result.current.status).toBe("idle");
    expect(result.current.version).toBe(5);
  });

  it("handles network errors gracefully", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network offline")),
    );

    const { result } = renderHook(() =>
      useAutosave({
        documentId: docId,
        initialVersion: 1,
        initialUpdatedAt: "2026-12-08T11:55:00.000Z",
        canEdit: true,
      }),
    );

    await act(async () => {
      await result.current.saveNow(makeDoc("Offline edit"));
    });

    expect(result.current.status).toBe("error");
    expect(result.current.errorMessage).toMatch(/network error/i);
  });

  it("syncVersion updates version without discarding pending queued edits", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: docId,
          version: 5,
          updatedAt: "2026-12-08T12:05:00.000Z",
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() =>
      useAutosave({
        documentId: docId,
        initialVersion: 3,
        initialUpdatedAt: "2026-12-08T12:00:00.000Z",
        canEdit: true,
        debounceMs: 500,
      }),
    );

    act(() => {
      result.current.scheduleSave(makeDoc("Pending body"));
      result.current.syncVersion(4, "2026-12-08T12:01:00.000Z");
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      content: makeDoc("Pending body"),
      expectedVersion: 4,
    });
    expect(result.current.version).toBe(5);
  });
});
