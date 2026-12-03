// Minimal types for the parts of d3-force-3d (MIT, used by 3d-force-graph)
// that the branch layout uses. The package ships no TypeScript types.
declare module "d3-force-3d" {
  export interface SimNode {
    id: string;
    x?: number;
    y?: number;
    z?: number;
    vx?: number;
    vy?: number;
    vz?: number;
    fx?: number | null;
    fy?: number | null;
    fz?: number | null;
  }
  export interface SimLink<N extends SimNode> {
    source: string | N;
    target: string | N;
  }
  export interface Force<N extends SimNode> {
    (alpha: number): void;
  }
  export interface Simulation<N extends SimNode> {
    force(name: string, force: Force<N> | null): this;
    randomSource(source: () => number): this;
    stop(): this;
    tick(iterations?: number): this;
    nodes(): N[];
  }
  export function forceSimulation<N extends SimNode>(
    nodes: N[],
    numDimensions?: number,
  ): Simulation<N>;
  export interface LinkForce<
    N extends SimNode,
    L extends SimLink<N>,
  > extends Force<N> {
    id(accessor: (node: N) => string): this;
    distance(value: number | ((link: L) => number)): this;
    strength(value: number | ((link: L) => number)): this;
  }
  export function forceLink<N extends SimNode, L extends SimLink<N>>(
    links: L[],
  ): LinkForce<N, L>;
  export interface ManyBodyForce<N extends SimNode> extends Force<N> {
    strength(value: number | ((node: N) => number)): this;
    distanceMax(value: number): this;
  }
  export function forceManyBody<N extends SimNode>(): ManyBodyForce<N>;
  export interface CollideForce<N extends SimNode> extends Force<N> {
    radius(value: number | ((node: N) => number)): this;
    iterations(value: number): this;
  }
  export function forceCollide<N extends SimNode>(): CollideForce<N>;
  export interface AxisForce<N extends SimNode> extends Force<N> {
    strength(value: number): this;
  }
  export function forceZ<N extends SimNode>(z?: number): AxisForce<N>;
}
