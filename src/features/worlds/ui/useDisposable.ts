// GPU resources created in code (not declared in JSX) are not released by
// React Three Fiber when they are replaced. This hook owns one such object:
// it is created for the given dependencies and disposed when they change or
// the component unmounts, so GPU buffers never pile up while the scene lives.
import { useEffect, useMemo, type DependencyList } from "react";

export function useDisposable<T extends { dispose(): void }>(
  create: () => T,
  deps: DependencyList,
): T {
  const value = useMemo(create, deps);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}
