import React from 'react';
import { DESIGN_TYPE_OPTIONS } from '../constants/designTypes.js';
import { GRID_TYPE_OPTIONS } from '../constants/gridTypes.js';
import { formatFileSize } from '../utils/fileUtils.js';
import './LeftSidebar.css';

const TOGGLE_OPTIONS = [
  { key: 'showGrid', label: 'Show Grid' },
  { key: 'showCenterLines', label: 'Show Center Lines' },
  { key: 'showMarginGuides', label: 'Show Margin Guides' },
  { key: 'showAlignmentGuides', label: 'Show Alignment Guides' },
];

export default function LeftSidebar({
  hasImage,
  imageMeta,
  imageDimensions,
  designType,
  gridType,
  toggles,
  dragOver,
  isAnalyzing,
  fileInputRef,
  onDrop,
  onDragOver,
  onDragLeave,
  onFileSelect,
  onRemoveImage,
  onReplaceImage,
  onDesignTypeChange,
  onGridTypeChange,
  onToggle,
  onAnalyze,
}) {
  return (
    <aside className="left-sidebar">
      <div className="sidebar-section">
        <h2 className="section-title">Upload Design</h2>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/jpg,image/webp"
          onChange={onFileSelect}
          className="file-input-hidden"
          aria-label="Upload design image"
        />

        {!hasImage ? (
          <div
            className={`upload-zone ${dragOver ? 'drag-over' : ''}`}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
          >
            <div className="upload-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 16V8M8 12l4-4 4 4" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round"/>
              </svg>
            </div>
            <p className="upload-text">Drag and drop your design</p>
            <p className="upload-hint">PNG, JPG, JPEG, WEBP</p>
          </div>
        ) : (
          <div className="image-preview-card">
            <div className="image-meta">
              <span className="image-name" title={imageMeta?.name}>{imageMeta?.name}</span>
              <span className="image-size">
                {imageDimensions
                  ? `${imageDimensions.width} × ${imageDimensions.height}px · ${formatFileSize(imageMeta?.size || 0)}`
                  : formatFileSize(imageMeta?.size || 0)}
              </span>
            </div>
            <div className="image-actions">
              <button type="button" className="btn-secondary" onClick={onReplaceImage}>
                Replace
              </button>
              <button type="button" className="btn-ghost" onClick={onRemoveImage}>
                Remove
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="sidebar-section">
        <h2 className="section-title">Design Type</h2>
        <div className="option-group">
          {DESIGN_TYPE_OPTIONS.map(opt => (
            <label key={opt.id} className={`option-card ${designType === opt.id ? 'selected' : ''}`}>
              <input
                type="radio"
                name="designType"
                value={opt.id}
                checked={designType === opt.id}
                onChange={() => onDesignTypeChange(opt.id)}
              />
              <span className="option-icon">{opt.icon}</span>
              <span className="option-label">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="sidebar-section">
        <h2 className="section-title">Grid System</h2>
        <div className="option-group compact">
          {GRID_TYPE_OPTIONS.map(opt => (
            <label key={opt.id} className={`option-row ${gridType === opt.id ? 'selected' : ''}`}>
              <input
                type="radio"
                name="gridType"
                value={opt.id}
                checked={gridType === opt.id}
                onChange={() => onGridTypeChange(opt.id)}
              />
              <span className="option-label">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="sidebar-section">
        <h2 className="section-title">Toggle Options</h2>
        <div className="toggle-group">
          {TOGGLE_OPTIONS.map(({ key, label }) => (
            <label key={key} className="toggle-row">
              <span className="toggle-label">{label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={toggles[key]}
                className={`toggle-switch ${toggles[key] ? 'on' : ''}`}
                onClick={() => onToggle(key)}
              >
                <span className="toggle-thumb" />
              </button>
            </label>
          ))}
        </div>
      </div>

      <div className="sidebar-footer">
        <button
          type="button"
          className="btn-analyze"
          onClick={onAnalyze}
          disabled={!hasImage || isAnalyzing}
        >
          {isAnalyzing ? (
            <>
              <span className="spinner" />
              Analyzing…
            </>
          ) : (
            'Analyze Layout'
          )}
        </button>
      </div>
    </aside>
  );
}
