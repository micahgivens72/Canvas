"use client";

import { useState, useCallback, useRef } from "react";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

const ALLOWED_TYPES = new Set([
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/pdf",
  "application/json",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

// Also accept by extension for files with missing MIME types
const ALLOWED_EXTENSIONS = new Set([
  ".txt",
  ".csv",
  ".md",
  ".pdf",
  ".json",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
]);

export interface FileContext {
  name: string;
  size: number;
  type: string;
  content: string; // base64 for binary, text for text files
}

export interface FileContextHook {
  files: FileContext[];
  addFiles: (fileList: File[]) => Promise<string[]>; // returns error messages
  removeFile: (name: string) => void;
  clearFiles: () => void;
  /** Formatted summary for feeding to agents */
  contextSummary: () => string;
}

function isTextType(type: string): boolean {
  return (
    type.startsWith("text/") ||
    type === "application/json"
  );
}

function isAllowed(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) {
    return `${file.name} is too large (${(file.size / 1024 / 1024).toFixed(1)}MB, max 10MB)`;
  }

  const ext = "." + file.name.split(".").pop()?.toLowerCase();
  if (!ALLOWED_TYPES.has(file.type) && !ALLOWED_EXTENSIONS.has(ext)) {
    return `${file.name} is not a supported file type`;
  }

  return null;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file"));
      }
    };
    reader.onerror = () => reject(reader.error);

    if (isTextType(file.type)) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  });
}

export function useFileContext(): FileContextHook {
  const [files, setFiles] = useState<FileContext[]>([]);
  const filesRef = useRef<FileContext[]>([]);

  const addFiles = useCallback(async (fileList: File[]): Promise<string[]> => {
    const errors: string[] = [];
    const newFiles: FileContext[] = [];

    for (const file of fileList) {
      const error = isAllowed(file);
      if (error) {
        errors.push(error);
        continue;
      }

      // Skip duplicates
      if (filesRef.current.some((f) => f.name === file.name)) {
        continue;
      }

      try {
        const content = await readFile(file);
        newFiles.push({
          name: file.name,
          size: file.size,
          type: file.type,
          content,
        });
      } catch {
        errors.push(`Failed to read ${file.name}`);
      }
    }

    if (newFiles.length > 0) {
      setFiles((prev) => {
        const next = [...prev, ...newFiles];
        filesRef.current = next;
        return next;
      });
    }

    return errors;
  }, []);

  const removeFile = useCallback((name: string) => {
    setFiles((prev) => {
      const next = prev.filter((f) => f.name !== name);
      filesRef.current = next;
      return next;
    });
  }, []);

  const clearFiles = useCallback(() => {
    setFiles([]);
    filesRef.current = [];
  }, []);

  const contextSummary = useCallback((): string => {
    if (filesRef.current.length === 0) return "";

    return filesRef.current
      .map((f) => {
        if (isTextType(f.type)) {
          return `[File: ${f.name}]\n${f.content}`;
        }
        return `[File: ${f.name} (${f.type}, ${(f.size / 1024).toFixed(0)}KB)]`;
      })
      .join("\n\n");
  }, []);

  return { files, addFiles, removeFile, clearFiles, contextSummary };
}
