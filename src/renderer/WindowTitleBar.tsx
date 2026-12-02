// Custom window title strip (the native one is hidden; Windows draws its
// caption buttons over the right end). The strip is the window drag area.
import { BrandMark } from "./BrandMark";

export function WindowTitleBar({ title }: { title: string }) {
  return (
    <header className="window-titlebar">
      <BrandMark size={14} />
      <span>{title}</span>
    </header>
  );
}
