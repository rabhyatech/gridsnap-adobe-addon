import React, { useRef, useEffect, useState } from 'react';
import GridOverlay from './GridOverlay.jsx';
import OverlayLegend from './OverlayLegend.jsx';
import './PreviewArea.css';

export default function PreviewArea({
  image,
  designType,
  gridType,
  toggles,
  analysis,
  imageDimensions,
  isAnalyzing,
  emptyState,
  onDrop,
  onDragOver,
  onDragLeave,
  dragOver,
}) {
  const containerRef = useRef(null);
  const [loadedDimensions, setLoadedDimensions] = useState(null);

  useEffect(() => {
    if (!image) {
      setLoadedDimensions(null);
      return;
    }

    const img = new Image();
    img.onload = () => {
      setLoadedDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = image;
  }, [image]);

  const dimensions = analysis?.imageDimensions || imageDimensions || loadedDimensions;

  if (!image) {
    return (
      <section className="preview-area preview-empty" ref={containerRef}>
        {emptyState}
      </section>
    );
  }

  const hasActiveOverlay = Object.values(toggles).some(Boolean);

  return (
    <section className="preview-area" ref={containerRef}>
      <div className="preview-canvas-wrapper">
        <div
          className={`preview-frame ${isAnalyzing ? 'analyzing' : ''} ${dragOver ? 'drag-over' : ''}`}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
        >
          <img
            src={image}
            alt="Design preview"
            className="preview-image"
          />
          <GridOverlay
            designType={designType}
            gridType={gridType}
            toggles={toggles}
            analysis={analysis}
            imageDimensions={dimensions}
          />
          {hasActiveOverlay && !isAnalyzing && (
            <OverlayLegend
              toggles={toggles}
              columns={analysis?.columns}
              gridType={gridType}
              imageDimensions={dimensions}
            />
          )}
          {isAnalyzing && (
            <div className="analyzing-overlay">
              <div className="analyzing-pulse" />
              <span>Analyzing layout…</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
