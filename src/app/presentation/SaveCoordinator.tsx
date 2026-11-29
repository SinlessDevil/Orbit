import { createContext, useContext, type ReactNode } from "react";
export class SaveCoordinator {
  private readonly participants = new Map<string, () => Promise<void>>();
  register(name: string, flush: () => Promise<void>) {
    this.participants.set(name, flush);
    return () => {
      if (this.participants.get(name) === flush) this.participants.delete(name);
    };
  }
  async flush() {
    for (const participant of [...this.participants.values()])
      await participant();
  }
}
const Context = createContext<SaveCoordinator | null>(null);
export function SaveCoordinatorProvider({
  value,
  children,
}: {
  value: SaveCoordinator;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useSaveCoordinator() {
  const value = useContext(Context);
  if (!value) throw new Error("SaveCoordinator provider is missing");
  return value;
}
