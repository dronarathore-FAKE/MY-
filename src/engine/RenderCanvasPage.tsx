import { useEffect, useRef } from 'react';
import { findSceneAtTime, type Scene } from '../lib/timeline';
import { RicksStageRenderer } from './stageRenderer';

declare global {
  interface Window {
    __ricksRenderReady?: boolean;
    __ricksInitStage?: (width: number, height: number) => void;
    __ricksRenderFrame?: (
      scenes: Scene[],
      timeSec: number,
      width: number,
      height: number,
      mouthLevel?: number
    ) => string;
  }
}

export function RenderCanvasPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<RicksStageRenderer | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = new RicksStageRenderer(canvas);
    rendererRef.current = stage;

    window.__ricksInitStage = (width: number, height: number) => {
      stage.setSize(width, height, true);
    };

    window.__ricksRenderFrame = (
      scenes: Scene[],
      timeSec: number,
      width: number,
      height: number,
      mouthLevel = 0.25
    ): string => {
      stage.setSize(width, height, true);
      const active = findSceneAtTime(scenes, timeSec) ?? scenes[0];
      if (active) {
        stage.renderScene(active, timeSec, mouthLevel);
      }
      return canvas.toDataURL('image/jpeg', 0.95);
    };

    window.__ricksRenderReady = true;

    return () => {
      window.__ricksRenderReady = false;
      stage.dispose();
      rendererRef.current = null;
    };
  }, []);

  return (
    <div className="w-screen h-screen bg-black overflow-hidden flex items-center justify-center">
      <canvas ref={canvasRef} id="ricks-render-canvas" className="block" />
    </div>
  );
}
