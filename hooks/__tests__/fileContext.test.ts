import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useFileContext } from "../useFileContext";

function createMockFile(
  name: string,
  content: string,
  type: string,
  size?: number
): File {
  const blob = new Blob([content], { type });
  const file = new File([blob], name, { type });
  if (size !== undefined) {
    Object.defineProperty(file, "size", { value: size });
  }
  return file;
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("useFileContext", () => {
  it("starts with empty files", () => {
    const { result } = renderHook(() => useFileContext());
    expect(result.current.files).toEqual([]);
    expect(result.current.contextSummary()).toBe("");
  });

  it("reads a text file", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      const errors = await result.current.addFiles([
        createMockFile("notes.txt", "Hello world", "text/plain"),
      ]);
      expect(errors).toEqual([]);
    });

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0].name).toBe("notes.txt");
    expect(result.current.files[0].content).toBe("Hello world");
  });

  it("reads a CSV file", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      const errors = await result.current.addFiles([
        createMockFile("data.csv", "a,b,c\n1,2,3", "text/csv"),
      ]);
      expect(errors).toEqual([]);
    });

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0].content).toBe("a,b,c\n1,2,3");
  });

  it("reads a JSON file as text", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("config.json", '{"key":"value"}', "application/json"),
      ]);
    });

    expect(result.current.files[0].content).toBe('{"key":"value"}');
  });

  it("reads an image file as data URL", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("photo.png", "fake-image-data", "image/png"),
      ]);
    });

    expect(result.current.files).toHaveLength(1);
    // DataURL starts with data:
    expect(result.current.files[0].content).toMatch(/^data:/);
  });

  it("rejects files over 10MB", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      const errors = await result.current.addFiles([
        createMockFile("huge.txt", "x", "text/plain", 11 * 1024 * 1024),
      ]);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain("too large");
    });

    expect(result.current.files).toHaveLength(0);
  });

  it("rejects unsupported file types", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      const errors = await result.current.addFiles([
        createMockFile("virus.exe", "bad", "application/x-msdownload"),
      ]);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain("not a supported file type");
    });

    expect(result.current.files).toHaveLength(0);
  });

  it("accepts files by extension when MIME type is empty", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      const file = createMockFile("readme.md", "# Hello", "");
      const errors = await result.current.addFiles([file]);
      expect(errors).toEqual([]);
    });

    expect(result.current.files).toHaveLength(1);
  });

  it("skips duplicate files by name", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("notes.txt", "first", "text/plain"),
      ]);
    });

    await act(async () => {
      await result.current.addFiles([
        createMockFile("notes.txt", "second", "text/plain"),
      ]);
    });

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0].content).toBe("first");
  });

  it("adds multiple files at once", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("a.txt", "AAA", "text/plain"),
        createMockFile("b.csv", "1,2", "text/csv"),
      ]);
    });

    expect(result.current.files).toHaveLength(2);
  });

  it("removes a file by name", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("a.txt", "AAA", "text/plain"),
        createMockFile("b.txt", "BBB", "text/plain"),
      ]);
    });

    act(() => {
      result.current.removeFile("a.txt");
    });

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0].name).toBe("b.txt");
  });

  it("clears all files", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("a.txt", "AAA", "text/plain"),
        createMockFile("b.txt", "BBB", "text/plain"),
      ]);
    });

    act(() => {
      result.current.clearFiles();
    });

    expect(result.current.files).toHaveLength(0);
  });

  it("generates context summary for text files", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("notes.txt", "Meeting notes here", "text/plain"),
      ]);
    });

    const summary = result.current.contextSummary();
    expect(summary).toContain("[File: notes.txt]");
    expect(summary).toContain("Meeting notes here");
  });

  it("generates context summary for binary files", async () => {
    const { result } = renderHook(() => useFileContext());

    await act(async () => {
      await result.current.addFiles([
        createMockFile("photo.png", "x".repeat(1024), "image/png"),
      ]);
    });

    const summary = result.current.contextSummary();
    expect(summary).toContain("[File: photo.png");
    expect(summary).toContain("image/png");
    expect(summary).toContain("KB");
  });
});
