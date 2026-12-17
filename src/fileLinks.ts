import { createContext, useContext } from "react";

/** Opens a workspace file in the Files view; provided by the app around chats. */
export const OpenFileContext = createContext<((path: string) => void) | null>(null);

export function useOpenFile(): ((path: string) => void) | null {
  return useContext(OpenFileContext);
}
