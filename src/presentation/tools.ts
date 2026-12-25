import { create } from 'zustand';

/** Presenter helpers. None of them changes the slide itself. */
export interface ToolsState {
  pointer: 'off' | 'dot' | 'spot';
  /** Point of the window the picture is enlarged around. */
  zoom: { x: number; y: number } | null;
  black: boolean;
}

export const useTools = create<ToolsState>()(() => ({ pointer: 'off', zoom: null, black: false }));

const mouse = { x: 0, y: 0 };
if (typeof window !== 'undefined')
  window.addEventListener('mousemove', (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY }));

export const nextPointer = () =>
  useTools.setState((s) => ({ pointer: ({ off: 'dot', dot: 'spot', spot: 'off' } as const)[s.pointer] }));
export const toggleZoom = () => useTools.setState((s) => ({ zoom: s.zoom ? null : { ...mouse } }));
export const toggleBlack = () => useTools.setState((s) => ({ black: !s.black }));
export const resetTools = () => useTools.setState({ zoom: null, black: false });
