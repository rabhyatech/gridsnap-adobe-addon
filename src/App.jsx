import React, { useState, useCallback, useRef } from 'react';
import LeftSidebar from './components/LeftSidebar.jsx';
import PreviewArea from './components/PreviewArea.jsx';
import RightDashboard from './components/RightDashboard.jsx';
import EmptyState from './components/EmptyState.jsx';
import { DESIGN_TYPES } from './constants/designTypes.js';
import { GRID_TYPES } from './constants/gridTypes.js';
import { analyzeLayout } from './utils/analysisEngine.js';
import { isValidImageFile, readFileAsDataURL, getImageDimensions } from './utils/fileUtils.js';
import './App.css';

const DEFAULT_TOGGLES = {
  showGrid: true,
  showCenterLines: true,
  showMarginGuides: true,
  showAlignmentGuides: true,
};

function App() {
  const [image, setImage] = useState(null);
  const [imageMeta, setImageMeta] = useState(null);
  const [designType, setDesignType] = useState(DESIGN_TYPES.SOCIAL_MEDIA);
  const [gridType, setGridType] = useState(GRID_TYPES.FOUR_COLUMN);
  const [toggles, setToggles] = useState(DEFAULT_TOGGLES);
  const [imageDimensions, setImageDimensions] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const handleDesignTypeChange = useCallback((type) => {
    setDesignType(type);
    setAnalysis(null);
  }, []);

  const handleGridTypeChange = useCallback((type) => {
    setGridType(type);
    setAnalysis(null);
  }, []);

  const handleFile = useCallback(async (file) => {
    if (!isValidImageFile(file)) return;
    try {
      const dataUrl = await readFileAsDataURL(file);
      const dimensions = await getImageDimensions(dataUrl);
      setImage(dataUrl);
      setImageDimensions(dimensions);
      setImageMeta({
        name: file.name,
        size: file.size,
        type: file.type,
      });
      setAnalysis(null);
    } catch (err) {
      console.error('Upload failed:', err);
    }
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const handleFileSelect = useCallback((e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  }, [handleFile]);

  const handleRemoveImage = useCallback(() => {
    setImage(null);
    setImageMeta(null);
    setImageDimensions(null);
    setAnalysis(null);
  }, []);

  const handleReplaceImage = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleToggle = useCallback((key) => {
    setToggles(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!image || isAnalyzing) return;
    setIsAnalyzing(true);
    try {
      const result = await analyzeLayout(image, designType, gridType);
      setAnalysis(result);
    } catch (err) {
      console.error('Analysis failed:', err);
    } finally {
      setIsAnalyzing(false);
    }
  }, [image, designType, gridType, isAnalyzing]);

  const hasImage = Boolean(image);

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-logo">
          <svg className="logo-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="currentColor" strokeWidth="1.5"/>
          </svg>
          <div className="logo-text">
            <span className="logo-title">GridSnap</span>
            <span className="logo-subtitle">Smart Grid & Alignment Assistant</span>
          </div>
        </div>
      </header>

      <main className="app-main">
        <LeftSidebar
          hasImage={hasImage}
          imageMeta={imageMeta}
          imageDimensions={imageDimensions}
          designType={designType}
          gridType={gridType}
          toggles={toggles}
          dragOver={dragOver}
          isAnalyzing={isAnalyzing}
          fileInputRef={fileInputRef}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onFileSelect={handleFileSelect}
          onRemoveImage={handleRemoveImage}
          onReplaceImage={handleReplaceImage}
          onDesignTypeChange={handleDesignTypeChange}
          onGridTypeChange={handleGridTypeChange}
          onToggle={handleToggle}
          onAnalyze={handleAnalyze}
        />

        <PreviewArea
          image={image}
          designType={designType}
          gridType={gridType}
          toggles={toggles}
          analysis={analysis}
          imageDimensions={imageDimensions}
          isAnalyzing={isAnalyzing}
          dragOver={dragOver}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          emptyState={<EmptyState />}
        />

        <RightDashboard
          analysis={analysis}
          hasImage={hasImage}
          isAnalyzing={isAnalyzing}
          gridType={gridType}
        />
      </main>
    </div>
  );
}

export default App;
