// Custom window title strip (the native one is hidden). Windows draws its
// caption buttons over the right end; macOS keeps its traffic lights at the
// left end, so the strip leaves room for them. The strip is the drag area.
import { BrandMark } from "./BrandMark";
import { isMac } from "../app/presentation/platform";

export function WindowTitleBar({ title }: { title: string }) {
  return (
    <header className={"window-titlebar" + (isMac ? " is-mac" : "")}>
      <span className="titlebar-mark">
        <BrandMark size={14} />
      </span>
      <span>{title}</span>
    </header>
  );
}
