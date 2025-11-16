import { useState, useEffect, useRef } from "react";

interface UseVerticalResizeOptions {
  initialHeight?: number; // in vh units
  minHeight?: number; // in vh units
  maxHeight?: number; // in vh units
}

export function useVerticalResize(options: UseVerticalResizeOptions = {}) {
  const {
    initialHeight = 50,
    minHeight = 20,
    maxHeight = 90,
  } = options;

  const [height, setHeight] = useState<number>(initialHeight);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const startYRef = useRef<number>(0);
  const startHeightRef = useRef<number>(initialHeight);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const deltaY = startYRef.current - e.clientY;
      const viewportHeight = window.innerHeight;
      const deltaVh = (deltaY / viewportHeight) * 100;
      const newHeight = Math.min(maxHeight, Math.max(minHeight, startHeightRef.current + deltaVh));
      setHeight(newHeight);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, minHeight, maxHeight]);

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    startYRef.current = e.clientY;
    startHeightRef.current = height;
  };

  return {
    height,
    handleResizeStart,
    isResizing,
  };
}
