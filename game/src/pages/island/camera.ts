import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { boundsFor, type Point } from './model';

let lastView = { zoom: 1, center: { x: 51, y: 51 } };
export function useCamera(territories: number) {
  const view = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(() => lastView.zoom);
  const pivot = useRef(lastView.center);
  const getCenter = useCallback(() => {
    const v = view.current,
      w = world.current;
    if (!v || !w?.offsetWidth || !w.offsetHeight) return pivot.current;
    return {
      x: (100 * (v.scrollLeft + v.clientWidth / 2 - w.offsetLeft)) / w.offsetWidth,
      y: (100 * (v.scrollTop + v.clientHeight / 2 - w.offsetTop)) / w.offsetHeight,
    };
  }, []);
  const center = useCallback((x: number, y: number) => {
    pivot.current = { x, y };
    const v = view.current,
      w = world.current;
    if (v && w) {
      v.scrollLeft = w.offsetLeft + (w.offsetWidth * x) / 100 - v.clientWidth / 2;
      v.scrollTop = w.offsetTop + (w.offsetHeight * y) / 100 - v.clientHeight / 2;
    }
  }, []);
  const locate = useCallback((clientX: number, clientY: number): Point => {
    const rect = world.current!.getBoundingClientRect();
    return {
      x: (100 * (clientX - rect.left)) / (rect.width || 1),
      y: (100 * (clientY - rect.top)) / (rect.height || 1),
    };
  }, []);
  useLayoutEffect(() => {
    const v = view.current!,
      w = world.current!,
      bed = w.parentElement!;
    const mapBounds = boundsFor(territories);
    function resize() {
      const width = v.clientWidth,
        height = v.clientHeight,
        portrait = width < height;
      if (!width) return;
      const worldWidth = (portrait ? Math.max(width, height * 1.41) : width) * zoom;
      const worldHeight = (portrait ? height : Math.max(width * 0.5, Math.min(width * 0.69, height))) * zoom;
      const mapWidth = (worldWidth * (mapBounds.width + 8)) / 100;
      const mapHeight = (worldHeight * (mapBounds.height + 8)) / 100;
      bed.style.width = Math.max(width, mapWidth) + 'px';
      bed.style.height = Math.max(height, mapHeight) + 'px';
      w.style.width = worldWidth + 'px';
      w.style.height = worldHeight + 'px';
      w.style.left = Math.max(0, (width - mapWidth) / 2) + ((4 - mapBounds.x) * worldWidth) / 100 + 'px';
      w.style.top = Math.max(0, (height - mapHeight) / 2) + ((4 - mapBounds.y) * worldHeight) / 100 + 'px';
      center(pivot.current.x, pivot.current.y);
    }
    resize();
    const rememberCenter = () => {
      pivot.current = getCenter();
    };
    v.addEventListener('scroll', rememberCenter, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(v);
    window.addEventListener('resize', resize);
    return () => {
      lastView = { zoom, center: getCenter() };
      v.removeEventListener('scroll', rememberCenter);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [zoom, center, getCenter, territories]);
  const change = (direction: 'home' | 'in' | 'out') => {
    if (direction === 'home') {
      center(50, 51);
      setZoom(1);
      return;
    }
    pivot.current = getCenter();
    setZoom((z) => Math.max(0.54, Math.min(1.6, z + (direction === 'in' ? 0.24 : -0.24))));
  };
  return { view, world, zoom, center, getCenter, change, locate };
}
